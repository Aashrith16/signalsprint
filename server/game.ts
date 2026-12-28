import { randomBytes, randomUUID, randomInt } from "node:crypto";
import type { View } from "@signalsprint/shared";
import { generate, deal } from "./puzzles.js";
export function select(seed: number) {
  return generate(seed, 5);
}
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
export function points(seconds: number, wrong: number) {
  return 100 + Math.floor((50 * seconds) / 60) - 10 * wrong;
}
export function roomCode(existing: Map<string, Game>) {
  let code: string;
  do {
    code = Array.from(
      { length: 6 },
      () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
    ).join("");
  } while (existing.has(code));
  return code;
}
export function player(name: string, socket: string) {
  return {
    name,
    socket,
    id: randomUUID(),
    token: randomBytes(32).toString("hex"),
    lines: [] as string[],
  };
}
export type Player = ReturnType<typeof player>;
export class Game {
  players: Player[] = [];
  phase: View["phase"] = "LOBBY";
  round = 0;
  score = 0;
  wrong = 0;
  deadline = 0;
  seen = new Set<string>();
  result?: View["result"];
  timer?: NodeJS.Timeout;
  last = Date.now();
  deck: ReturnType<typeof select>;
  constructor(
    public code: string,
    seed: number | ReturnType<typeof select> = randomInt(2 ** 32),
  ) {
    this.deck = typeof seed === "number" ? select(seed) : seed;
  }
  get capacity() {
    return 6;
  }
  add(p: Player) {
    check(this.phase === "LOBBY", "Game already started");
    check(this.players.length < this.capacity, "Room full");
    check(
      !this.players.some((q) => q.name.toLowerCase() === p.name.toLowerCase()),
      "Name taken",
    );
    this.players.push(p);
    this.updateRoster();
  }
  protected updateRoster() {
    /* Quick Play has one fixed team. */
  }
  removeOffline(host: Player, id: string) {
    check(host === this.players[0], "Host only");
    check(this.phase === "LOBBY", "Roster locked");
    const index = this.players.findIndex((x) => x.id === id);
    check(
      index > 0 && !this.players[index].socket,
      "Only offline guests can be removed",
    );
    this.players.splice(index, 1);
    this.updateRoster();
  }
  advance(p: Player, round: number) {
    check(p === this.players[0], "Host only");
    check(
      round === this.round && this.phase === (round ? "ROUND_RESULT" : "LOBBY"),
      "Invalid transition",
    );
    check(
      this.players.length >= 2 && this.players.every((x) => x.socket),
      "Need at least two players and everyone online",
    );
    this.begin(Date.now() + 60000);
  }
  begin(deadline: number) {
    this.phase = "ROUND_ACTIVE";
    const hands = deal(this.deck[this.round++], this.players.length);
    this.players.forEach((x, i) => (x.lines = hands[i].map((r) => r.line)));
    this.deadline = deadline;
    this.wrong = 0;
    this.seen.clear();
    this.result = undefined;
  }
  end(reason: NonNullable<View["result"]>["reason"], now: number) {
    if (this.phase !== "ROUND_ACTIVE") return;
    clearTimeout(this.timer);
    const earned =
      reason === "Solved"
        ? points(Math.ceil((this.deadline - now) / 1000), this.wrong)
        : 0;
    this.score += earned;
    this.result = {
      reason,
      points: earned,
      answer: this.deck[this.round - 1].answer,
    };
    this.phase = this.round === 5 ? "FINISHED" : "ROUND_RESULT";
  }
  submit(p: Player, round: number, answer: string, id: string) {
    check(this.players.includes(p), "Unauthorized");
    const now = Date.now();
    check(
      this.phase === "ROUND_ACTIVE" &&
        this.round === round &&
        now < this.deadline,
      "Round closed",
    );
    const key = p.id + id;
    check(!this.seen.has(key), "Duplicate submission");
    this.seen.add(key);
    if (this.deck[round - 1].answer === answer) {
      this.end("Solved", now);
      return true;
    }
    if (++this.wrong === 3) this.end("Out of attempts", now);
    return false;
  }
  snapshot(p: Player): View {
    check(this.players.includes(p), "Unauthorized");
    return this.view();
  }
  view(): View {
    const { code, round, score, wrong, phase, result, deadline } = this;
    return {
      code,
      round,
      score,
      wrong,
      phase,
      result,
      deadline,
      now: Date.now(),
      host: this.players[0].id,
      players: this.players.map(({ id, name, socket }) => ({
        id,
        name,
        online: !!socket,
      })),
    };
  }
}
