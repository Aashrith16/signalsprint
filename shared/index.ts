export type Phase = "LOBBY" | "ROUND_ACTIVE" | "ROUND_RESULT" | "FINISHED";
export type View = {
  code: string;
  host: string;
  players: { id: string; name: string; online: boolean }[];
  phase: Phase;
  round: number;
  deadline: number;
  now: number;
  wrong: number;
  score: number;
  result?: {
    answer: string;
    points: number;
    reason: "Solved" | "Time up" | "Out of attempts";
  };
};
export type Session = { id: string; code: string; token: string };
export interface Requests {
  create: (data: { name: string }) => void;
  join: (data: { name: string; code: string }) => void;
  resume: (data: Session) => void;
  start: () => void;
  next: (data: { round: number }) => void;
  submit: (data: { round: number; answer: string; requestId: string }) => void;
}
export interface Events {
  session: (data: Session) => void;
  state: (data: View) => void;
  clues: (data: { round: number; lines: string[] }) => void;
  verdict: (correct: boolean) => void;
  problem: (message: string) => void;
  expired: () => void;
}
