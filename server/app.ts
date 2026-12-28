import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { z } from "zod";
import type { Events, Requests } from "@signalsprint/shared";
import { Game, player, roomCode, check, type Player } from "./game.js";
const name = z
  .string()
  .trim()
  .normalize()
  .min(1)
  .max(24)
  .regex(/^[\p{L}\p{M}\p{N} _.-]+$/u);
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6}$/);
const round = z.number().int().min(1).max(5);
export function createApp() {
  const app = express();
  app.get("/api/health", (_, res) => res.json({ ok: true }));
  app.use(express.static("client/dist"));
  const http = createServer(app);
  const io = new Server<Requests, Events>(http, { maxHttpBufferSize: 4096 });
  const rooms = new Map<string, Game>();
  const limits = new Map<string, number[]>();
  function limit(key: string, max: number) {
    const recent = (limits.get(key) ?? []).filter(
      (t) => t > Date.now() - 10000,
    );
    check(recent.length < max, "Slow down and retry in 10 seconds");
    limits.set(key, [...recent, Date.now()]);
  }
  function publish(g: Game) {
    g.last = Date.now();
    io.to(g.code).emit("state", g.view());
  }
  function sweep() {
    for (const [key, t] of limits)
      if (t.at(-1)! <= Date.now() - 10000) limits.delete(key);
    for (const [key, g] of rooms)
      if (Date.now() - g.last >= 1800000) {
        clearTimeout(g.timer);
        rooms.delete(key);
        io.to(key).emit("expired");
        io.in(key).socketsLeave(key);
      }
  }
  const cleanup = setInterval(sweep, 30000);
  io.on("connection", (s) => {
    let game: Game | undefined, me: Player | undefined;
    function guard(fn: () => void) {
      try {
        fn();
      } catch (e) {
        s.emit(
          "problem",
          e instanceof z.ZodError
            ? "Check your input"
            : e instanceof Error
              ? e.message
              : "Invalid request",
        );
      }
    }
    function current(): [Game, Player] {
      check(
        game && rooms.get(game.code) === game && me && me.socket === s.id,
        "Unauthorized",
      );
      return [game, me];
    }
    function attach(g: Game, p: Player) {
      game = g;
      me = p;
      p.socket = s.id;
      s.join(g.code);
      s.emit("session", { token: p.token, id: p.id, code: g.code });
      publish(g);
      if (g.phase === "ROUND_ACTIVE")
        s.emit("clues", { round: g.round, lines: p.lines });
    }
    function available() {
      limit("entry" + s.handshake.address, 40);
      check(!game || rooms.get(game.code) !== game, "Already joined");
    }
    s.on("create", (data) =>
      guard(() => {
        available();
        limit("create" + s.handshake.address, 10);
        const p = player(z.object({ name }).parse(data).name, s.id);
        const g = new Game(roomCode(rooms));
        g.add(p);
        rooms.set(g.code, g);
        attach(g, p);
      }),
    );
    s.on("join", (data) =>
      guard(() => {
        available();
        const input = z.object({ name, code }).parse(data);
        const g = rooms.get(input.code);
        check(g, "Room not found");
        const p = player(input.name, s.id);
        g.add(p);
        attach(g, p);
      }),
    );
    s.on("resume", (data) =>
      guard(() => {
        available();
        const input = z
          .object({ code, id: z.uuid(), token: z.string().length(64) })
          .parse(data);
        const g = rooms.get(input.code);
        const p = g?.players.find(
          (x) => x.id === input.id && x.token === input.token,
        );
        check(g && p, "Session unavailable");
        if (p.socket) io.sockets.sockets.get(p.socket)?.disconnect();
        attach(g, p);
      }),
    );
    function advance(n: number) {
      const [g, p] = current();
      g.advance(p, n);
      publish(g);
      for (const x of g.players)
        io.to(x.socket).emit("clues", { round: g.round, lines: x.lines });
      function expire() {
        if (g.phase !== "ROUND_ACTIVE" || g.round !== n + 1) return;
        if (Date.now() < g.deadline) {
          g.timer = setTimeout(expire, g.deadline - Date.now());
          return;
        }
        g.end("Time up", Date.now());
        publish(g);
      }
      g.timer = setTimeout(expire, g.deadline - Date.now());
    }
    s.on("start", () => guard(() => advance(0)));
    s.on("next", (data) =>
      guard(() => advance(z.object({ round }).parse(data).round)),
    );
    s.on("submit", (data) =>
      guard(() => {
        const [g, p] = current();
        limit(p.id, 10);
        const v = z
          .object({
            round,
            answer: z.string().regex(/^\d{4}$/),
            requestId: z.string().min(1).max(64),
          })
          .parse(data);
        s.emit("verdict", g.submit(p, v.round, v.answer, v.requestId));
        publish(g);
      }),
    );
    s.on("disconnect", () => {
      if (game && me && me.socket === s.id && rooms.get(game.code) === game) {
        me.socket = "";
        publish(game);
      }
    });
  });
  return {
    http,
    rooms,
    sweep,
    close: () => {
      clearInterval(cleanup);
      for (const g of rooms.values()) clearTimeout(g.timer);
      return io.close();
    },
  };
}
