import { createApp } from "../server/app.js";
import { io, type Socket } from "socket.io-client";
import type { Events, Requests, View } from "@signalsprint/shared";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import assert from "node:assert/strict";
const app = createApp();
app.http.listen(0, "127.0.0.1");
await once(app.http, "listening");
const url = "http://127.0.0.1:" + (app.http.address() as AddressInfo).port;
type Client = Socket<Events, Requests>;
const clients: Client[] = [],
  errors: string[] = [];
let joined = 0,
  hands = 0,
  connected = 0;
const started = Date.now();
async function open() {
  const c: Client = io(url, {
    forceNew: true,
    transports: ["websocket"],
    reconnection: false,
  });
  clients.push(c);
  c.on("problem", (m) => errors.push(m));
  c.on("connect_error", (e) => errors.push(e.message));
  await new Promise<void>((r) => c.once("connect", r));
  connected++;
  return c;
}
async function run() {
  const h = await open();
  h.emit("create", { name: "Organizer", tournament: true });
  const code = await new Promise<string>((r) =>
    h.once("session", (s) => r(s.code)),
  );
  const players = await Promise.all(
    Array.from({ length: 32 }, async (_, i) => {
      const c = await open();
      c.emit("join", { name: "Seat " + i, code });
      await new Promise<void>((r) => c.once("session", () => r()));
      joined++;
      return c;
    }),
  );
  const active = players.map(
    (c) =>
      new Promise<void>((r) =>
        c.once("clues", (v) => {
          if (v.lines.length) hands++;
          r();
        }),
      ),
  );
  h.emit("start");
  await Promise.all(active);
  const result = new Promise<View>((r) =>
    h.on("state", (v) => {
      if (v.phase === "ROUND_RESULT") r(v);
    }),
  );
  const answer = app.rooms.get(code)!.deck[0].answer;
  players
    .slice(0, 8)
    .forEach((c) => c.emit("submit", { round: 1, answer, requestId: "test" }));
  assert.equal((await result).teams?.filter((t) => t.solved === 1).length, 8);
  assert.equal(hands, 32);
  assert.equal(clients.filter((c) => c.connected).length, 33);
  assert.deepEqual(errors, []);
}
let timeout: NodeJS.Timeout;
try {
  await Promise.race([
    run(),
    new Promise((_, reject) => {
      timeout = setTimeout(() => reject(Error("Load timeout")), 15000);
    }),
  ]);
} finally {
  clearTimeout(timeout!);
  console.log({
    connected,
    joined,
    hands,
    errors,
    elapsedMs: Date.now() - started,
  });
  clients.forEach((c) => c.disconnect());
  await app.close();
}
