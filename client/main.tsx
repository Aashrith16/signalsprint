import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef } from "react";
import { io, type Socket } from "socket.io-client";
import type { Events, Requests, View, Session } from "@signalsprint/shared";
import { QRCodeSVG } from "qrcode.react";
import {
  Activity,
  ArrowRight,
  ArrowLeft,
  Users,
  Trophy,
  Copy,
  Link2,
  LockKeyhole,
  Timer,
  Layers,
  Radio,
  BookOpen,
  X,
  Check,
  LogIn,
  Zap,
  Medal,
} from "lucide-react";
import { Signal } from "./Signal.js";
import "@fontsource-variable/manrope";
import "@fontsource-variable/space-grotesk";
import "./style.css";
const socket: Socket<Events, Requests> = io({ autoConnect: false });
window.addEventListener("pagehide", () => socket.disconnect());
window.addEventListener("pageshow", (event) => {
  if (event.persisted) socket.connect();
});
const invitation = new URLSearchParams(location.search).get("room");
function reset() {
  sessionStorage.removeItem("player");
  location.replace("/");
}
const colors = [
  "#42e4af",
  "#fbbf24",
  "#93c5fd",
  "#fda4af",
  "#c4b5fd",
  "#67e8f9",
  "#f9a8d4",
  "#fdba74",
];
function Invite({ code }: { code: string }) {
  const url = location.origin + "/?room=" + code;
  const [message, set] = useState("");
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      set("Copied to clipboard");
    } catch {
      set(value);
    }
  }
  return (
    <section className="panel invite">
      <QRCodeSVG title="Scan to join" size={144} value={url} marginSize={4} />
      <div>
        <small>Room code</small>
        <h2 data-testid="code">{code}</h2>
        <div className="flex gap-2">
          <button className="soft" onClick={() => copy(code)}>
            <Copy />
            Code
          </button>
          <button className="soft" onClick={() => copy(url)}>
            <Link2 />
            Link
          </button>
        </div>
        {message && <p role="status">{message}</p>}
      </div>
      <a href={url} target="_blank" rel="noopener noreferrer">
        Open join link ↗
      </a>
      {["localhost", "127.0.0.1"].includes(location.hostname) && (
        <p>Local only · Open via a LAN address to invite phones.</p>
      )}
    </section>
  );
}
function Roster({ v, id }: { v: View; id?: string }) {
  const groups = v.teams
    ? [
        { name: "Organizer", index: -1 },
        ...[...v.teams].sort((a, b) => a.index - b.index),
      ]
    : [{ name: "Players", index: 0 }];
  return (
    <section className="panel">
      <div className="row">
        <h3>Participants</h3>
        <small>
          {v.players.length - (v.teams ? 1 : 0)} / {v.teams ? 32 : 6}
        </small>
      </div>
      {groups.map((g) => (
        <div key={g.name}>
          <small className="groupname" style={{ color: colors[g.index] }}>
            {g.name}
          </small>
          {v.players
            .filter(
              (p) => (p.team ?? (v.teams ? "Organizer" : "Players")) === g.name,
            )
            .map((p) => (
              <div key={p.id} className="member">
                <i className={p.online ? "on" : ""} />
                <span>{p.name}</span>
                {id === p.id && <em>You</em>}
                {v.host === p.id && <Trophy />}
                <small>
                  {p.online
                    ? v.phase === "LOBBY"
                      ? "Ready"
                      : "Online"
                    : "Offline"}
                </small>
                {v.phase === "LOBBY" &&
                  id === v.host &&
                  !p.online &&
                  p.id !== id && (
                    <button
                      className="soft"
                      aria-label={"Remove offline " + p.name}
                      onClick={() => socket.emit("removeOffline", { id: p.id })}
                    >
                      <X />
                    </button>
                  )}
              </div>
            ))}
        </div>
      ))}
    </section>
  );
}
function Board({ v }: { v: View }) {
  return (
    <section className="panel board">
      <div className="row">
        <h3>{v.phase === "FINISHED" ? "Final rankings" : "Leaderboard"}</h3>
        <Medal />
      </div>
      {v.teams?.map((t, i) => (
        <div className="member standing" key={t.name}>
          <em>#{i + 1}</em>
          <div>
            <strong style={{ color: colors[t.index] }}>
              {t.name}
              {v.team === t.name ? " · You" : ""}
            </strong>
            <p>
              {t.status ?? "Solving"} · {t.solved} solved · {t.misses} missed
            </p>
          </div>
          <strong>
            {t.score} pts{t.gain !== undefined && <p>+{t.gain} round</p>}
          </strong>
        </div>
      ))}
      <p>
        Points first, then more solves, fewer misses and original team order.
      </p>
    </section>
  );
}
function App() {
  const [v, set] = useState<View>(),
    [session, identify] = useState<Session>(),
    [hand, deal] = useState<{ round: number; lines: string[] }>();
  const [online, connect] = useState(false),
    [error, say] = useState(""),
    [page, go] = useState(invitation ? "Join room" : "Home"),
    [remaining, tick] = useState(60);
  const help = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    socket.on("connect", () => {
      const saved = sessionStorage.getItem("player");
      if (saved) socket.emit("resume", JSON.parse(saved));
      else {
        connect(true);
        say("");
      }
    });
    socket.on("connect_error", (e) => {
      say(socket.active ? "Reconnecting…" : e.message);
    });
    socket.on("disconnect", (reason) => {
      connect(false);
      if (reason === "io server disconnect") say("Session opened elsewhere");
    });
    socket.on("session", (p) => {
      connect(true);
      sessionStorage.setItem("player", JSON.stringify(p));
      identify(p);
      history.replaceState(null, "", "/");
    });
    socket.on("state", (view) => {
      set(view);
      say("");
    });
    socket.on("clues", deal);
    socket.on("problem", say);
    socket.on("expired", () => say("Room expired"));
    socket.connect();
  }, []);
  useEffect(() => {
    if (!v) return;
    const end = performance.now() + (v.continueAt ?? v.deadline) - v.now;
    const update = () =>
      tick(Math.max(0, Math.ceil((end - performance.now()) / 1000)));
    update();
    const timer = setInterval(update, 200);
    return () => clearInterval(timer);
  }, [v]);
  const host = v?.host === session?.id;
  const bypass = !!v?.continueAt && !remaining;
  const ready =
    v &&
    v.players.length >= (v.teams ? 5 : 2) &&
    (bypass || v.players.every((p) => p.online));
  const join = page === "Join room",
    cup = page === "Tournament";
  const active = v?.phase === "ROUND_ACTIVE",
    final = v?.phase === "FINISHED",
    organizer = v?.teams && host;
  const retry =
    [
      "Room expired",
      "Session unavailable",
      "Session opened elsewhere",
    ].includes(error) || !!(error && !socket.active);
  return (
    <>
      <header>
        <strong className="brand">
          <span>
            <Activity />
          </span>
          SignalSprint
        </strong>
        <div className="flex items-center gap-5">
          <small className="status">
            <i className={online ? "on" : ""} />
            {online ? "Connected" : "Connecting"}
          </small>
          <button
            className="plain"
            aria-label="How to play"
            onClick={() => help.current?.showModal()}
          >
            <BookOpen />
            <span>How to play</span>
          </button>
        </div>
      </header>
      <dialog ref={help}>
        <button
          className="plain float-right"
          aria-label="Close"
          onClick={() => help.current?.close()}
        >
          <X />
        </button>
        <h2>How to play</h2>
        {[
          "Gather your team in person or on a call. Keep tournament discussions within your team.",
          "Read your private clues aloud. A, B, C and D mark the digits from left to right. A code can start with zero.",
          "Combine a sum and a difference. If A + B = 8 and A − B = 2, add them to get 2 × A = 10. So A is 5 and B is 3.",
          "Anyone on your team can submit. Three misses or 60 seconds ends your turn.",
          "Solve for 100 points plus up to 50 for speed, minus 10 per miss. Highest total after five rounds wins.",
        ].map((line, i) => (
          <p key={i}>
            {i + 1}. {line}
          </p>
        ))}
      </dialog>
      {error && (
        <div role="alert">
          {error}
          {retry && <button onClick={reset}>Return home</button>}
        </div>
      )}
      {!v ? (
        page === "Home" ? (
          <main className="home">
            <div className="hero">
              <div>
                <small>
                  <Radio /> Multiplayer puzzle game
                </small>
                <h1>
                  Connect.
                  <br />
                  Collaborate.
                  <br />
                  <em>Crack the code.</em>
                </h1>
                <p>
                  Everyone gets a different clue. Put them together to unlock a
                  four-digit code before the clock runs out.
                </p>
                <div className="stats">
                  <span>
                    <Layers />5 rounds
                  </span>
                  <span>
                    <Timer />
                    60s each
                  </span>
                  <span>
                    <Zap />3 attempts
                  </span>
                </div>
              </div>
              <Signal />
            </div>
            <div className="modes">
              {["Quick Play", "Tournament"].map((m, i) => (
                <button
                  key={m}
                  className={"mode " + (i ? "gold" : "")}
                  onClick={() => go(m)}
                >
                  <span className="symbol">{i ? <Trophy /> : <Users />}</span>
                  <span>
                    <strong>{m}</strong>
                    <p>
                      {i
                        ? "4–32 players · Team battle"
                        : "2–6 players · Solve together"}
                    </p>
                  </span>
                  <ArrowRight />
                </button>
              ))}
            </div>
            <div className="join">
              <span>Have a room code?</span>
              <button className="plain" onClick={() => go("Join room")}>
                <LogIn />
                Join room
              </button>
            </div>
          </main>
        ) : (
          <main className="setup">
            <button
              className="plain"
              onClick={() => {
                go("Home");
                say("");
                history.replaceState(null, "", "/");
              }}
            >
              <ArrowLeft />
              Back
            </button>
            <section className="panel">
              <small>
                {join ? <LogIn /> : cup ? <Trophy /> : <Users />}
                {join ? "Invitation" : "Host setup"}
              </small>
              <h2>{page}</h2>
              <p>
                {join
                  ? "Use the code from your host."
                  : cup
                    ? "Organize the event without playing. We’ll balance 4–32 players into teams as they join."
                    : "Play alongside your teammates and control the rounds."}
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  const name = String(f.get("name"));
                  if (join)
                    socket.emit("join", { name, code: String(f.get("code")) });
                  else socket.emit("create", { name, tournament: cup });
                }}
              >
                <label>
                  Display name
                  <input
                    name="name"
                    required
                    maxLength={24}
                    placeholder="Enter your name"
                    autoComplete="off"
                  />
                </label>
                {join && (
                  <label>
                    Room code
                    <input
                      name="code"
                      required
                      pattern="[a-zA-Z0-9]{6}"
                      className="uppercase"
                      defaultValue={invitation ?? ""}
                      placeholder="ABC123"
                      maxLength={6}
                    />
                  </label>
                )}
                <button disabled={!online}>
                  {join ? "Enter room" : "Create & enter"}
                  <ArrowRight />
                </button>
              </form>
            </section>
          </main>
        )
      ) : (
        <main className="room">
          <div className="row">
            <small>
              <Radio />
              {v.teams ? "Tournament" : "Quick Play"}
              {organizer ? " / Organizer" : v.team ? " / " + v.team : ""}
            </small>
            {v.round > 0 && <small>Round {v.round} / 5</small>}
          </div>
          {!v.players[0].online && (
            <p role="status">
              Host offline · Controls return when the host reconnects.
            </p>
          )}
          {v.phase === "LOBBY" ? (
            <>
              <h2>Team lobby</h2>
              <div className="gridarea">
                <div>
                  <Invite code={v.code} />
                  <section className="panel">
                    <p>
                      {!ready
                        ? "Waiting for at least " +
                          (v.teams ? "four" : "two") +
                          " players and everyone online."
                        : host
                          ? "Everyone’s ready. Start when your team is set."
                          : "Ready! Waiting for the host."}
                    </p>
                    {host && (
                      <button
                        disabled={!online || !ready}
                        onClick={() => socket.emit("start")}
                      >
                        Start game
                        <ArrowRight />
                      </button>
                    )}
                  </section>
                </div>
                <Roster v={v} id={session?.id} />
              </div>
            </>
          ) : (
            <div className="gridarea">
              <article className={final ? "panel victory" : "panel"}>
                <div className="row">
                  {active ? (
                    <div
                      className={"clock " + (remaining <= 10 ? "urgent" : "")}
                      style={{
                        background:
                          "conic-gradient(currentColor " +
                          remaining * 6 +
                          "deg,#29374b 0)",
                      }}
                    >
                      <span>{remaining}s</span>
                    </div>
                  ) : (
                    <Trophy className="prize" />
                  )}
                  {!organizer && <b>{v.score} pts</b>}
                </div>
                {active ? (
                  organizer ? (
                    <>
                      <h2>Round in progress</h2>
                      <p>
                        {v.teams?.filter((t) => t.status).length} of{" "}
                        {v.teams?.length} teams finished. Scores update live.
                      </p>
                    </>
                  ) : v.waiting ? (
                    <>
                      <h2>Team finished</h2>
                      <p>
                        {v.teams?.find((t) => t.name === v.team)?.status} ·
                        Waiting for the other teams. The code will appear when
                        the round ends.
                      </p>
                    </>
                  ) : (
                    <>
                      <small className="groupname">
                        <LockKeyhole /> Private clues
                      </small>
                      <p>A B C D are the digits from left to right.</p>
                      {hand?.round === v.round &&
                        hand.lines.map((l) => (
                          <div className="clue" key={l}>
                            {l}
                          </div>
                        ))}
                      {v.wrong > 0 && (
                        <p role="status">Incorrect guess. Check your clues.</p>
                      )}
                      <form
                        key={v.round}
                        onSubmit={(e) => {
                          e.preventDefault();
                          const answer = String(
                            new FormData(e.currentTarget).get("answer"),
                          );
                          socket.emit("submit", {
                            round: v.round,
                            answer,
                            requestId: crypto
                              .getRandomValues(new Uint32Array(4))
                              .join("-"),
                          });
                          e.currentTarget.reset();
                        }}
                      >
                        <label>
                          Team answer · {3 - v.wrong} left
                          <input
                            required
                            inputMode="numeric"
                            name="answer"
                            pattern="[0-9]{4}"
                            maxLength={4}
                            placeholder="0000"
                          />
                        </label>
                        <button disabled={!online || !remaining}>
                          Submit answer
                          <Check />
                        </button>
                      </form>
                    </>
                  )
                ) : (
                  <>
                    <h2>
                      {final
                        ? v.teams
                          ? v.teams[0].name + " wins!"
                          : "Game complete"
                        : (v.result?.reason ?? "Round complete")}
                    </h2>
                    {final && v.teams && (
                      <div className="champions">
                        {v.players
                          .filter((p) => p.team === v.teams?.[0].name)
                          .map((p) => (
                            <span key={p.id}>{p.name}</span>
                          ))}
                      </div>
                    )}
                    <p>
                      {final && v.teams
                        ? "Championship · " + v.teams[0].score + " pts · "
                        : ""}
                      Code {v.solution ?? v.result?.answer}
                      {v.result ? " · +" + v.result.points + " pts" : ""}
                    </p>
                    {final ? (
                      <button onClick={reset}>Back to home</button>
                    ) : host ? (
                      <>
                        <button
                          disabled={!online || !ready}
                          onClick={() =>
                            socket.emit("next", { round: v.round })
                          }
                        >
                          {v.continueAt && v.players.some((p) => !p.online)
                            ? "Continue without offline players"
                            : "Next round"}
                          <ArrowRight />
                        </button>
                        {v.continueAt && v.players.some((p) => !p.online) ? (
                          <p role="status">
                            {remaining
                              ? "Reconnect window · " + remaining + "s. "
                              : "You can continue. "}
                            Offline players keep their clues and can rejoin
                            mid-round.
                          </p>
                        ) : (
                          !ready && <p>Waiting for everyone to reconnect.</p>
                        )}
                      </>
                    ) : (
                      <p>Waiting for your host.</p>
                    )}
                  </>
                )}
              </article>
              <div>
                {v.teams && <Board v={v} />}
                {(!final || !v.teams) && <Roster v={v} id={session?.id} />}
              </div>
            </div>
          )}
        </main>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
