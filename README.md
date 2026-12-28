# SignalSprint

**Connect. Collaborate. Crack the code.**

A real-time browser game for workplace teams. Everyone receives a different part of a four-digit puzzle. Talk through the clues in person or on a call and beat the shared clock.

![SignalSprint mode selection](docs/screenshots/home.png)

| Mode       | Players             | How it works                                                                      |
| ---------- | ------------------- | --------------------------------------------------------------------------------- |
| Quick Play | 2–6 including host  | One team solves together. Anyone can submit.                                      |
| Tournament | 4–32 plus organizer | Balanced teams race on identical puzzles. A non-playing organizer runs the event. |

Five rounds, 60 seconds each. A correct answer earns 100 points plus up to 50 for speed, minus 10 per previous miss. Three wrong guesses or a timeout earn zero for the round. Tournament answers stay hidden until all teams finish or time runs out. Ties go to more solves, fewer misses, then original team order.

## Run locally

Use Node.js 24 and npm 11 from the repository root.

```sh
npm ci
npm run build
npm start
```

Open [SignalSprint](http://127.0.0.1:3001). Pick a mode, enter a display name, then share the lobby link or code. Use fresh tabs for separate players. Duplicating an active tab can copy its session. For development, stop the built service and use `npm run dev` with the URL Vite prints.

## Architecture

React, TypeScript, Vite and Tailwind CSS share one origin with Express and Socket.IO. Zod validates incoming messages. Shared TypeScript contracts describe what can go over the wire. The server controls private hands, attempts, deadlines and scores. Each puzzle is checked against all 10,000 four-digit strings and every supported hand size.

A tournament coordinator shares one seeded deck across separate team games. In-memory state keeps the demo simple and requires one server instance. Restarts clear all rooms. Refresh the same tab to recover a seat. The host and all participants must be online to advance.

## Verification

- `npm test` runs 20 domain and Socket.IO tests including two live 60-second expiry checks.
- `npm run load` checks 32 players plus an organizer against a temporary local server.
- With Microsoft Edge and the built service running, `npm run smoke` plays Quick Play and `npm run championship` plays a five-context tournament. Both completed five rounds locally.
- `npm run lint`, `npm run typecheck` and `npm run build` check the workspace.

[Quick Play](docs/screenshots/quick-play.png) · [Lobby](docs/screenshots/lobby.png) · [Mobile clues](docs/screenshots/phone-arena.png) · [Final rankings](docs/screenshots/championship.png)

## Deployment

[render.yaml](render.yaml) defines one Node web service. Build with `npm ci --include=dev && npm run build`, start with `npm start`, bind HOST to 0.0.0.0, use the platform PORT and check /api/health. No public deployment has been made. See the [Day 2 report](docs/DAY_02_REPORT.md) for Wi-Fi testing, limitations, deployment steps and a demo checklist.
