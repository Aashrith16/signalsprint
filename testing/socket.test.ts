import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { io, type Socket } from "socket.io-client";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import type { Requests, Events, Session, View } from "@signalsprint/shared";
import { createApp } from "../server/app.js";
type Client = Socket<Events, Requests>;
let app: ReturnType<typeof createApp>, url: string;
const clients: Client[] = [];
beforeEach(async () => {
  app = createApp();
  app.http.listen(0, "127.0.0.1");
  await once(app.http, "listening");
  url = "http://127.0.0.1:" + (app.http.address() as AddressInfo).port;
});
afterEach(async () => {
  vi.useRealTimers();
  clients.splice(0).forEach((c) => c.disconnect());
  await app.close();
});
async function client() {
  const c: Client = io(url, { forceNew: true, transports: ["websocket"] });
  clients.push(c);
  await new Promise<void>((resolve) => c.once("connect", resolve));
  return c;
}
const state = (c: Client) => new Promise<View>((r) => c.once("state", r));
const session = (c: Client) =>
  new Promise<Session>((r) => c.once("session", r));
const problem = (c: Client) => new Promise<string>((r) => c.once("problem", r));
const clues = (c: Client) =>
  new Promise<Parameters<Events["clues"]>[0]>((r) => c.once("clues", r));
async function create() {
  const a = await client();
  a.emit("create", { name: "Host" });
  const { code } = await session(a);
  return { a, code, g: app.rooms.get(code)! };
}
async function pair() {
  const room = await create(),
    b = await client();
  const changed = state(room.a);
  b.emit("join", { name: "Guest", code: room.code });
  const saved = await session(b);
  expect((await changed).players).toHaveLength(2);
  return { ...room, b, saved };
}
it("serves health and assigns unique six character rooms", async () => {
  expect(await (await fetch(url + "/api/health")).json()).toEqual({ ok: true });
  const codes = await Promise.all(
    Array.from({ length: 6 }, async () => (await create()).code),
  );
  expect(new Set(codes).size).toBe(6);
  codes.forEach((x) => expect(x).toMatch(/^[A-Z0-9]{6}$/));
});
it("rejects unknown rooms, invalid names, duplicate names and overflow", async () => {
  const { code } = await create(),
    c = await client();
  c.emit("join", { code: "000000", name: "Test" });
  expect(await problem(c)).toMatch(/not found/);
  c.emit("join", { code, name: "   " });
  expect(await problem(c)).toMatch(/input/);
  c.emit("join", { code, name: " host " });
  expect(await problem(c)).toMatch(/taken/);
  for (let i = 0; i < 5; i++) {
    const x = await client();
    x.emit("join", { code, name: String(i) });
    await session(x);
  }
  c.emit("join", { code, name: "extra" });
  expect(await problem(c)).toMatch(/full/);
});
it("requires two players, host authority and valid transitions", async () => {
  const { a, code } = await create();
  a.emit("start");
  expect(await problem(a)).toMatch(/two/);
  const b = await client();
  b.emit("join", { code, name: "B" });
  await session(b);
  b.emit("start");
  expect(await problem(b)).toMatch(/Host/);
  a.emit("start");
  await clues(a);
  a.emit("start");
  expect(await problem(a)).toMatch(/transition/);
  b.emit("next", { round: 1 });
  expect(await problem(b)).toMatch(/Host/);
});
it("isolates rooms and private deliveries, validates submissions and scores", async () => {
  const { a, b, g, saved } = await pair();
  const other = await create();
  const outside: unknown[] = [],
    hands: string[][] = [];
  other.a.onAny((...args) => outside.push(args));
  for (const c of [a, b]) c.on("clues", (v) => hands.push(v.lines));
  const start = state(a),
    privateB = clues(b);
  a.emit("start");
  const v = await start;
  await privateB;
  expect(v.phase).toBe("ROUND_ACTIVE");
  expect(JSON.stringify(v)).not.toMatch(/answer|token|lines|socket/);
  expect(JSON.stringify(v)).not.toContain(saved.token);
  const submit = { answer: g.deck[0].answer, round: 1, requestId: "x" };
  const stranger = await client();
  stranger.emit("submit", submit);
  expect(await problem(stranger)).toBe("Unauthorized");
  other.a.emit("submit", submit);
  expect(await problem(other.a)).toMatch(/closed/);
  a.emit("submit", { ...submit, answer: "12" });
  expect(await problem(a)).toMatch(/input/);
  const update = state(b);
  a.emit("submit", {
    ...submit,
    answer: submit.answer === "0000" ? "0001" : "0000",
  });
  expect((await update).wrong).toBe(1);
  const result = state(a);
  b.emit("submit", submit);
  const end = await result;
  expect(end.phase).toBe("ROUND_RESULT");
  expect(end.score).toBe(
    100 + Math.floor((50 * Math.ceil((v.deadline - end.now) / 1000)) / 60) - 10,
  );
  expect(hands).toHaveLength(2);
  expect(hands).toEqual(expect.arrayContaining(g.players.map((p) => p.lines)));
  expect(hands[0]).not.toEqual(hands[1]);
  expect(outside).toEqual([["problem", "Round closed"]]);
  const next = state(b);
  a.emit("next", { round: 1 });
  expect((await next).round).toBe(2);
});
it("restores identity and private hand only with the session token", async () => {
  const { a, b, g, saved } = await pair();
  a.emit("start");
  const hand = await clues(b);
  const left = state(a);
  b.disconnect();
  expect((await left).players[1].online).toBe(false);
  const c = await client();
  c.emit("resume", { ...saved, token: "z".repeat(64) });
  expect(await problem(c)).toMatch(/unavailable/);
  const back = state(a),
    restored = clues(c);
  c.emit("resume", saved);
  expect(await session(c)).toEqual(saved);
  expect(await restored).toEqual(hand);
  expect((await back).players[1].online).toBe(true);
  expect(g.players).toHaveLength(2);
});
it("expires an active round and cleans up idle rooms and timers", async () => {
  const { a, g } = await pair();
  a.emit("start");
  await clues(a);
  const result = state(a);
  expect((await result).result).toMatchObject({ reason: "Time up", points: 0 });
  expect(Date.now()).toBeGreaterThanOrEqual(g.deadline);
  a.emit("next", { round: 1 });
  await clues(a);
  const clear = vi.spyOn(globalThis, "clearTimeout");
  g.last = Date.now() - 1800001;
  app.sweep();
  expect(app.rooms.size).toBe(0);
  expect(clear).toHaveBeenCalledWith(g.timer);
  clear.mockRestore();
}, 75000);
it("protects tournament hands, host recovery, team authority and global reveal", async () => {
  const h = await client(),
    outsider = await create();
  const hidden: unknown[] = [];
  h.on("clues", (x) => hidden.push(x));
  outsider.a.onAny((...args) => hidden.push(args));
  h.emit("create", { name: "Host", tournament: true });
  const saved = await session(h),
    code = saved.code;
  const group: Client[] = [];
  for (let i = 0; i < 4; i++) {
    const c = await client();
    c.emit("join", { name: "Player " + i, code });
    await session(c);
    group.push(c);
  }
  const [a, b] = group;
  const received = group.map((c) => clues(c));
  h.emit("start");
  const hands = await Promise.all(received);
  const g = app.rooms.get(code)!;
  group.forEach((_, i) =>
    expect(hands[i].lines).toEqual(g.players[i + 1].lines),
  );
  const answer = g.deck[0].answer;
  const input = { round: 1, answer, requestId: "test" };
  h.emit("submit", input);
  expect(await problem(h)).toMatch(/competitors/);
  a.emit("submit", { ...input, team: "Orbit" } as typeof input);
  expect(await problem(a)).toMatch(/input/);
  const waiting = state(b);
  a.emit("submit", input);
  const early = await waiting;
  expect(early.phase).toBe("ROUND_ACTIVE");
  expect(early.score).toBe(0);
  expect(JSON.stringify(early)).not.toMatch(/solution|answer|token|lines/);
  const off = state(a);
  h.disconnect();
  expect((await off).players[0].online).toBe(false);
  const back = await client(),
    resume = state(back);
  back.emit("resume", saved);
  expect((await resume).deadline).toBe(early.deadline);
  back.emit("next", { round: 1 });
  expect(await problem(back)).toMatch(/transition/);
  const end = state(back);
  b.emit("submit", input);
  expect((await end).solution).toBe(answer);
  back.emit("next", { round: 1 });
  expect((await state(back)).round).toBe(2);
  expect(hidden).toEqual([]);
});
it("expires a real tournament round without revealing the answer to an early finisher", async () => {
  const h = await client();
  h.emit("create", { name: "Organizer", tournament: true });
  const { code } = await session(h);
  const g = app.rooms.get(code)!;
  const competitors: Client[] = [];
  for (let i = 0; i < 4; i++) {
    const c = await client();
    c.emit("join", { name: "Guest " + i, code });
    await session(c);
    competitors.push(c);
  }
  h.emit("start");
  await clues(competitors[0]);
  const answer = g.deck[0].answer;
  const early = state(competitors[0]);
  competitors[0].emit("submit", { round: 1, requestId: "solve", answer });
  const waiting = await early;
  expect(waiting.waiting).toBe(true);
  expect(waiting.solution).toBeUndefined();
  const end = await state(competitors[0]);
  expect(end.solution).toBe(answer);
  expect(end.score).toBe(waiting.score);
  expect(end.teams?.some((t) => t.status === "Time up")).toBe(true);
  expect(end.now).toBeGreaterThanOrEqual(waiting.deadline);
}, 75000);
it("limits rapid join attempts", async () => {
  const c = await client();
  for (let i = 0; i < 40; i++) {
    c.emit("join", { code: "000000", name: "X" });
    expect(await problem(c)).toMatch(/not found/);
  }
  c.emit("join", { code: "000000", name: "X" });
  expect(await problem(c)).toMatch(/Slow down/);
});
