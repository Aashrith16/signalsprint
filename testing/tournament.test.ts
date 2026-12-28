import { expect, it, vi, afterEach } from "vitest";
import { Tournament, rank } from "../server/tournament.js";
import { player } from "../server/game.js";
afterEach(() => {
  vi.useRealTimers();
});
function setup(n = 4) {
  const g = new Tournament("ABCDEF", 10);
  for (let i = 0; i <= n; i++) g.add(player("P" + i, "S" + i));
  return g;
}
it("bounds offline waits, keeps hands private and accepts a returning player", () => {
  vi.useFakeTimers();
  const g = setup(),
    [h, a, b] = g.players;
  a.socket = "";
  expect(() => g.advance(h, 0)).toThrow(/reconnect/);
  a.socket = "first";
  g.advance(h, 0);
  g.submit(a, 1, g.deck[0].answer, "1");
  g.submit(b, 1, g.deck[0].answer, "1");
  const score = g.snapshot(a).score;
  a.socket = "";
  expect(g.snapshot(h).continueAt).toBe(Date.now() + 20000);
  vi.advanceTimersByTime(19999);
  expect(() => g.advance(h, 1)).toThrow(/reconnect/);
  vi.advanceTimersByTime(1);
  expect(() => g.advance(b, 1)).toThrow(/Host/);
  g.advance(h, 1);
  expect(g.snapshot(h).continueAt).toBeUndefined();
  expect(a.lines.length).toBeGreaterThan(0);
  expect(JSON.stringify(g.snapshot(b))).not.toMatch(/lines|answer|solution/);
  a.socket = "restored";
  expect(g.submit(a, 2, g.deck[1].answer, "2")).toBe(true);
  expect(g.snapshot(a).score).toBe(score + 150);
});
it("balances every supported size with organizer excluded", () => {
  const g = setup(3);
  expect(() => g.advance(g.players[0], 0)).toThrow(/4–32/);
  for (let i = 4; i <= 32; i++) {
    g.add(player("P" + i, "S" + i));
    const sizes = g.teams.map((t) => t.game.players.length);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(2);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(6);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect(g.teamOf(g.players[0])).toBeUndefined();
    expect(new Set(g.teams.flatMap((t) => t.game.players)).size).toBe(i);
  }
  expect(() => g.add(player("extra", "s"))).toThrow(/full/);
});
it("synchronizes challenges, hides early results, locks attempts and expires unfinished teams", () => {
  vi.useFakeTimers();
  const g = setup(7),
    [host, a, b] = g.players;
  g.advance(host, 0);
  expect(() => g.advance(host, 0)).toThrow();
  expect(() => g.advance(a, 1)).toThrow(/Host/);
  for (const t of g.teams) {
    expect(t.game.deck).toBe(g.deck);
    expect(t.game.deadline).toBe(g.deadline);
    expect(t.game.players.flatMap((x) => x.lines).sort()).toEqual(
      g.deck[0].rules.map((r) => r.line).sort(),
    );
  }
  const answer = g.deck[0].answer;
  expect(() => g.submit(host, 1, answer, "h")).toThrow();
  g.submit(a, 1, answer === "0000" ? "1111" : "0000", "a");
  expect(g.snapshot(b).wrong).toBe(0);
  expect(g.submit(a, 1, answer, "b")).toBe(true);
  expect(g.snapshot(a).waiting).toBe(true);
  for (const p of g.players)
    expect(JSON.stringify(g.snapshot(p))).not.toMatch(
      /solution|answer|token|lines|socket/,
    );
  expect(() => g.submit(a, 1, answer, "c")).toThrow();
  expect(() => g.advance(host, 1)).toThrow();
  vi.advanceTimersByTime(60000);
  expect(() => g.submit(b, 1, answer, "c")).toThrow();
  g.end("Time up", Date.now());
  expect(g.snapshot(a).score).toBe(140);
  expect(g.snapshot(b).result).toMatchObject({
    reason: "Time up",
    answer,
    points: 0,
  });
  expect(g.snapshot(host).solution).toBe(answer);
});
it("only lets the host clear offline lobby seats and rebalances the roster", () => {
  const g = setup(9);
  const [host, a, b] = g.players;
  expect(() => g.removeOffline(host, b.id)).toThrow();
  b.socket = "";
  expect(() => g.removeOffline(a, b.id)).toThrow(/Host/);
  g.removeOffline(host, b.id);
  expect(g.teams.map((t) => t.game.players.length)).toEqual([4, 4]);
  expect(g.teamOf(b)).toBeUndefined();
  g.advance(host, 0);
  a.socket = "";
  expect(() => g.removeOffline(host, a.id)).toThrow(/locked/);
});
it("ranks by points, solves, misses and original order", () => {
  const base = { name: "Nova", score: 100, index: 0, solved: 1, misses: 1 };
  for (const change of [
    { score: 99 },
    { solved: 0 },
    { misses: 2 },
    { index: 1 },
  ])
    expect(rank(base, { ...base, ...change })).toBeLessThan(0);
});
it("finishes once after five synchronized rounds with a cumulative winner", () => {
  vi.useFakeTimers();
  const g = setup(),
    [h, a, b] = g.players;
  for (let i = 1; i <= 5; i++) {
    g.advance(h, i - 1);
    const answer = g.deck[i - 1].answer;
    for (let j = 0; j < 3; j++)
      g.submit(a, i, answer === "0000" ? "1111" : "0000", String(j));
    expect(g.snapshot(a).waiting).toBe(true);
    expect(g.snapshot(b).wrong).toBe(0);
    g.submit(b, i, answer, "x");
    expect(g.snapshot(h).teams?.[0].score).toBe(150 * i);
  }
  expect(g.phase).toBe("FINISHED");
  expect(g.snapshot(h).teams?.[0].name).toBe(g.teamOf(b)?.name);
  expect(() => g.advance(h, 5)).toThrow();
});
