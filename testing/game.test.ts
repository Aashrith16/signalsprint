import { expect, it, vi, afterEach } from "vitest";
import { Game, player, points, select } from "../server/game.js";
import { build, deal, matches } from "../server/puzzles.js";
afterEach(() => {
  vi.useRealTimers();
});
function setup() {
  const g = new Game("ABCDEF", 42);
  const a = player("A", "one"),
    b = player("B", "two");
  g.add(a);
  g.add(b);
  g.advance(a, 0);
  return { g, a, b };
}
it("keeps a leading zero and exhaustively verifies the puzzle", () => {
  expect(matches(build("0123", [0, 1, 2, 3]).rules)).toEqual(["0123"]);
});
it("generates reproducible unique rounds and ambiguous individual hands", () => {
  for (const seed of [0, 42, 98765, 4294967295]) {
    const deck = select(seed);
    expect(deck.map((p) => p.answer)).toEqual(
      select(seed).map((p) => p.answer),
    );
    expect(new Set(deck.map((p) => p.answer)).size).toBe(5);
    for (const p of deck) {
      expect(matches(p.rules)).toEqual([p.answer]);
      for (let n = 2; n <= 6; n++) {
        const hands = deal(p, n);
        expect(hands.flat()).toHaveLength(6);
        for (const hand of hands) {
          expect(hand.length).toBeGreaterThan(0);
          expect(matches(hand).length).toBeGreaterThan(1);
        }
      }
    }
  }
});
it("floors the bonus and subtracts each penalty", () => {
  expect(points(60, 0)).toBe(150);
  expect(points(31, 2)).toBe(105);
  expect(points(0, 1)).toBe(90);
});
it("rejects even a correct answer at the deadline before a timer runs", () => {
  vi.useFakeTimers();
  const { g, b } = setup();
  vi.setSystemTime(g.deadline);
  expect(() => g.submit(b, 1, g.deck[0].answer, "a")).toThrow("closed");
  expect(g.score).toBe(0);
});
it("shares three attempts and rejects replayed requests", () => {
  const { g, a, b } = setup();
  const wrong = g.deck[0].answer === "0000" ? "0001" : "0000";
  g.submit(a, 1, wrong, "x");
  expect(() => g.submit(a, 1, wrong, "x")).toThrow("Duplicate");
  expect(g.wrong).toBe(1);
  g.submit(b, 1, wrong, "x");
  g.submit(a, 1, wrong, "y");
  expect(g.result).toMatchObject({ reason: "Out of attempts", points: 0 });
  expect(() => g.submit(b, 1, g.deck[0].answer, "z")).toThrow();
});
it("scores once, rejects stale rounds and ends after five", () => {
  vi.useFakeTimers();
  const { g, a, b } = setup();
  for (let i = 1; i <= 5; i++) {
    if (i > 1) g.advance(a, i - 1);
    expect(() => g.submit(b, i - 1, "0000", "old")).toThrow();
    vi.advanceTimersByTime(30000);
    expect(g.submit(b, i, g.deck[i - 1].answer, "ok")).toBe(true);
    expect(() => g.submit(a, i, g.deck[i - 1].answer, "again")).toThrow();
    expect(g.score).toBe(125 * i);
  }
  expect(g.phase).toBe("FINISHED");
  expect(() => g.advance(a, 5)).toThrow();
});
