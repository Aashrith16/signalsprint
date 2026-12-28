export type Phase = "LOBBY" | "ROUND_ACTIVE" | "ROUND_RESULT" | "FINISHED";
export type Standing = {
  name: string;
  index: number;
  score: number;
  solved: number;
  misses: number;
  status?: "Solved" | "Time up" | "Out of attempts";
  gain?: number;
};
export type View = {
  teams?: Standing[];
  team?: string;
  waiting?: boolean;
  continueAt?: number;
  solution?: string;
  code: string;
  host: string;
  players: { id: string; name: string; online: boolean; team?: string }[];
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
  create: (data: { tournament?: boolean; name: string }) => void;
  join: (data: { name: string; code: string }) => void;
  resume: (data: Session) => void;
  removeOffline: (data: { id: string }) => void;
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
