import { createRoot } from "react-dom/client";
import { useState, useEffect } from "react";
import { io, type Socket } from "socket.io-client";
import type { Events, Requests, View, Session } from "@signalsprint/shared";
import "./style.css";
const socket: Socket<Events, Requests> = io({ autoConnect: false });
function reset() {
  sessionStorage.removeItem("player");
  location.reload();
}
function App() {
  const [view, set] = useState<View>(),
    [session, identify] = useState<Session>(),
    [hand, deal] = useState<{ round: number; lines: string[] }>();
  const [online, connect] = useState(false),
    [error, say] = useState(""),
    [join, mode] = useState(false),
    [answer, type] = useState(""),
    [remaining, tick] = useState(60);
  useEffect(() => {
    socket.on("connect", () => {
      connect(true);
      const saved = sessionStorage.getItem("player");
      if (saved) socket.emit("resume", JSON.parse(saved));
    });
    socket.on("disconnect", (reason) => {
      connect(false);
      if (reason === "io server disconnect") say("Session opened elsewhere");
    });
    socket.on("session", (p) => {
      sessionStorage.setItem("player", JSON.stringify(p));
      identify(p);
    });
    socket.on("state", (v) => {
      set(v);
      say("");
    });
    socket.on("clues", deal);
    socket.on("problem", say);
    socket.on("expired", () => say("Room expired"));
    socket.connect();
  }, []);
  useEffect(() => {
    if (!view) return;
    const end = performance.now() + view.deadline - view.now;
    const update = () =>
      tick(Math.max(0, Math.ceil((end - performance.now()) / 1000)));
    update();
    const id = setInterval(update, 200);
    return () => clearInterval(id);
  }, [view]);
  useEffect(() => {
    type("");
  }, [view?.round]);
  const host = view?.host === session?.id;
  const ready =
    view && view.players.length >= 2 && view.players.every((p) => p.online);
  const active = view?.phase === "ROUND_ACTIVE";
  return (
    <>
      <header>
        <strong>
          <svg width="36" height="36" viewBox="0 0 36 36">
            <rect width="36" height="36" rx="10" fill="#34D399" />
            <path
              d="M4 19H11L15 9L20 27L24 16H32"
              stroke="#090F1C"
              fill="none"
              strokeWidth="3"
              strokeLinejoin="round"
            />
          </svg>
          SignalSprint
        </strong>
        <small>{online ? "●  Connected" : "○  Offline"}</small>
      </header>
      <main>
        <section>
          <small>01 / QUICK PLAY</small>
          {!view ? (
            <>
              <h1>
                Share clues.
                <br />
                <em>Crack the code.</em>
              </h1>
              <p>
                Each teammate holds part of the puzzle. Talk it through and find
                the four digits before time runs out.
              </p>
              <div className="flex gap-6 mt-8">
                {[
                  ["2–6", "Players"],
                  ["5", "Rounds"],
                  ["60s", "Per round"],
                ].map(([n, title]) => (
                  <div key={n}>
                    <b>{n}</b>
                    <p>{title}</p>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2>Room code</h2>
              <h1 className="tracking-wider" data-testid="code">
                {view.code}
              </h1>
              <p>Team · {view.players.length}/6</p>
              {view.players.map((p) => (
                <div className="row" key={p.id}>
                  <span>
                    {p.name}
                    {p.id === session?.id ? " (you)" : ""}
                  </span>
                  <small>
                    {!p.online
                      ? "Offline"
                      : p.id === view.host
                        ? "★ Host"
                        : "● Online"}
                  </small>
                </div>
              ))}
            </>
          )}
        </section>
        <article>
          {!view ? (
            <>
              <h2>Play with your team</h2>
              <nav>
                {["Create room", "Join room"].map((label, i) => (
                  <button
                    key={label}
                    aria-pressed={join === !!i}
                    onClick={() => {
                      mode(!!i);
                      say("");
                    }}
                  >
                    {label}
                  </button>
                ))}
              </nav>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  const name = String(f.get("name"));
                  if (join)
                    socket.emit("join", { name, code: String(f.get("code")) });
                  else socket.emit("create", { name });
                }}
              >
                <label>
                  Display name
                  <input
                    required
                    maxLength={24}
                    name="name"
                    placeholder="Enter your name"
                  />
                </label>
                {join && (
                  <label>
                    Room code
                    <input
                      className="uppercase"
                      required
                      minLength={6}
                      maxLength={6}
                      name="code"
                      placeholder="ABC123"
                    />
                  </label>
                )}
                <button disabled={!online}>
                  {join ? "Enter room" : "Create & enter"} →
                </button>
              </form>
              <p className="text-sm text-center mt-5">
                {join
                  ? "Ask your host for the six-character code."
                  : "You’ll be the host. Share your code to invite others."}
              </p>
            </>
          ) : view.phase === "LOBBY" ? (
            <>
              <h2>Team lobby</h2>
              <p>
                {!host
                  ? "Waiting for your host to start."
                  : ready
                    ? "Everyone’s online. Ready to play?"
                    : "Share the room code. You need at least two players and everyone online."}
              </p>
              {host && (
                <button
                  disabled={!ready || !online}
                  onClick={() => socket.emit("start")}
                >
                  Start game →
                </button>
              )}
            </>
          ) : (
            <>
              <div className="row">
                <small>Round {view.round} / 5</small>
                <b>{view.score} pts</b>
              </div>
              {active ? (
                <>
                  <h2>Your private clues · {remaining}s</h2>
                  <p>A B C D are the digits from left to right.</p>
                  {view.wrong > 0 && (
                    <p role="status" className="mt-3 text-amber-300">
                      Incorrect guess. Check the clues together before trying
                      again.
                    </p>
                  )}
                  {hand?.round === view.round &&
                    hand.lines.map((l) => (
                      <div key={l} className="clue">
                        {l}
                      </div>
                    ))}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      socket.emit("submit", {
                        answer,
                        round: view.round,
                        requestId: crypto
                          .getRandomValues(new Uint32Array(4))
                          .join("-"),
                      });
                      type("");
                    }}
                  >
                    <label>
                      Team answer · {3 - view.wrong}{" "}
                      {view.wrong === 2 ? "attempt" : "attempts"} left
                      <input
                        inputMode="numeric"
                        pattern="[0-9]{4}"
                        required
                        maxLength={4}
                        value={answer}
                        onChange={(e) => type(e.target.value)}
                        placeholder="0000"
                      />
                    </label>
                    <button disabled={!online || !remaining}>
                      Submit answer
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <h2>
                    {view.phase === "FINISHED"
                      ? "Game complete"
                      : view.result?.reason}
                  </h2>
                  <p>
                    {view.result?.reason} · Code {view.result?.answer} · +
                    {view.result?.points} pts
                  </p>
                  {view.phase === "FINISHED" ? (
                    <button onClick={reset}>Back to Quick Play</button>
                  ) : host ? (
                    <button
                      disabled={!online || !ready}
                      onClick={() => socket.emit("next", { round: view.round })}
                    >
                      Next round →
                    </button>
                  ) : (
                    <p>Waiting for your host.</p>
                  )}
                </>
              )}
            </>
          )}
          {error && (
            <p role="alert" className="mt-4 text-amber-300">
              {error}
            </p>
          )}
          {[
            "Room expired",
            "Session unavailable",
            "Session opened elsewhere",
          ].includes(error) && <button onClick={reset}>Return home</button>}
        </article>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
