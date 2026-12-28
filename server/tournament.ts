import { Game, check, type Player } from "./game.js";
import type { Standing, View } from "@signalsprint/shared";
const names = [
  "Nova",
  "Orbit",
  "Flux",
  "Comet",
  "Echo",
  "Prism",
  "Zenith",
  "Vega",
];
export function rank(a: Standing, b: Standing) {
  return (
    b.score - a.score ||
    b.solved - a.solved ||
    a.misses - b.misses ||
    a.index - b.index
  );
}
export class Tournament extends Game {
  private continueAt = 0;
  get capacity() {
    return 33;
  }
  teams: { game: Game; name: string; solved: number; misses: number }[] = [];
  protected override updateRoster() {
    const entrants = this.players.slice(1);
    const count = Math.max(2, Math.ceil(entrants.length / 4));
    this.teams = names.slice(0, count).map((name) => ({
      name,
      game: new Game(this.code, this.deck),
      solved: 0,
      misses: 0,
    }));
    entrants.forEach((x, i) => this.teams[i % count].game.add(x));
  }
  teamOf(p: Player) {
    return this.teams.find((t) => t.game.players.includes(p));
  }
  override advance(p: Player, round: number) {
    check(this.players[0] === p, "Host only");
    check(
      round === this.round && this.phase === (round ? "ROUND_RESULT" : "LOBBY"),
      "Invalid transition",
    );
    check(
      this.players.length >= 5 &&
        this.players.length <= 33 &&
        this.teams.length >= 2 &&
        this.teams.every(
          (t) => t.game.players.length >= 2 && t.game.players.length <= 6,
        ),
      "Need 4–32 players in balanced teams",
    );
    check(
      this.players.every((x) => x.socket) ||
        (round > 0 && Date.now() >= this.continueAt),
      "Waiting for everyone to reconnect",
    );
    this.deadline = Date.now() + 60000;
    this.phase = "ROUND_ACTIVE";
    this.round++;
    this.teams.forEach((t) => t.game.begin(this.deadline));
  }
  override submit(p: Player, round: number, answer: string, id: string) {
    const t = this.teamOf(p);
    check(t, "Only competitors can answer");
    const correct = t.game.submit(p, round, answer, id);
    if (correct) t.solved++;
    else t.misses++;
    if (this.teams.every((x) => x.game.result)) this.finish();
    return correct;
  }
  private finish() {
    // Anchor grace to the result so repeated disconnects cannot restart it.
    this.continueAt = Date.now() + 20_000;
    clearTimeout(this.timer);
    this.phase = this.round === 5 ? "FINISHED" : "ROUND_RESULT";
  }
  override end(reason: "Time up", now: number) {
    if (this.phase !== "ROUND_ACTIVE" || now < this.deadline) return;
    for (const t of this.teams) t.game.end(reason, now);
    this.finish();
  }
  override snapshot(p: Player): View {
    const v = super.snapshot(p);
    if (this.phase === "ROUND_RESULT") v.continueAt = this.continueAt;
    const mine = this.teamOf(p);
    const reveal = this.phase === "ROUND_RESULT" || this.phase === "FINISHED";
    v.players.forEach((x, i) => (x.team = this.teamOf(this.players[i])?.name));
    v.teams = this.teams
      .map(({ name, game, solved, misses }, index) => ({
        name,
        index,
        score: game.score,
        solved,
        misses,
        status: game.result?.reason,
        gain: game.result?.points,
      }))
      .sort(rank);
    if (reveal) v.solution = this.deck[this.round - 1].answer;
    if (mine) {
      v.team = mine.name;
      v.wrong = mine.game.wrong;
      v.score = mine.game.score;
      v.waiting = !reveal && !!mine.game.result;
      if (reveal) v.result = mine.game.result;
    }
    return v;
  }
}
