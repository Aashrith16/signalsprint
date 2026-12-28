# SignalSprint Day 1 • 28 December 2026

## Delivered scope

Quick Play runs on a single Node process. A host creates a room, up to five colleagues join and the team plays five 60-second rounds. Each player sees a private hand and the team shares three incorrect attempts per round. Any member can solve. The host advances between rounds. The Midnight Pulse interface uses React, Vite, Tailwind and responsive CSS.

## Run and demonstrate

Use PowerShell with Node 24 and npm 11. No database or external service is required.

```powershell
Set-Location D:\SignalSprint
npm.cmd ci
npm.cmd run build
npm.cmd start
```

1. Visit http://127.0.0.1:3001/api/health and check that ok is true. Open http://127.0.0.1:3001 in Edge and again in an InPrivate window. A duplicated tab can copy session storage, so start from separate windows.
2. Enter Asha and select **Create & enter**. Read the six-character code. In the other window choose **Join room**, enter Sam and the code, then select **Enter room**. Watch both rosters update.
3. As Asha select **Start game**. Compare the three clues per window. Refresh Sam’s window to demonstrate recovery. The deadline stays fixed.
4. Read A through D as digit positions. Find the pair with both a sum and a difference. Add the two results and divide by two to get the first named digit. Subtract that digit from the sum to get its partner. Use the other sums to find the remaining digits. Check parity and ordering.
5. For example, if B + D = 9 and B − D = 3, then B = 6 and D = 3. If D + A = 3 and A + C = 8, the code is **0683**. This example illustrates the method. Use the live numbers for your game.
6. Change one digit and submit once. Confirm both players have two attempts left. Submit the real code from Sam’s window. Compare the round award and total. Only Asha can choose **Next round**.
7. Let one round expire to see zero points. Solve or use all three attempts in the remaining rounds. Compare totals after round five. Choose **Back to Quick Play** on each screen.

For development use `npm.cmd run dev` instead of start. Vite proxies /api and /socket.io to Express. PORT defaults to 3001 and is configurable in the root .env. Keep the built and development servers on separate ports if running both. The default listener is loopback only.

## Project structure and data flow

| Path                       | Role                                                                                          |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| client/main.tsx, style.css | Forms, roster, hand, local countdown, result and session recovery                             |
| shared/index.ts            | TypeScript definitions for messages and safe public fields                                    |
| server/main.ts             | Loads configuration and starts the HTTP listener                                              |
| server/app.ts              | Express health and static routes, Socket.IO, validation, timers, throttling and room registry |
| server/game.ts             | Per-team membership, transitions, idempotency, public projection and scoring                  |
| server/puzzles.ts          | Deterministic generation, candidate checks and dealing                                        |
| testing                    | Vitest domain and network tests plus an Edge smoke script                                     |
| package-lock.json          | Exact dependency tree restored by npm ci                                                      |

```mermaid
flowchart LR
  A[Host browser] <--> S[Express and Socket.IO]
  B[Guest browser] <--> S
  S --> V[Zod and membership checks]
  V --> G[Game per room]
  G --> P[Private puzzle deck]
  G --> R[Public view]
  R --> S
  G --> H[Individual hand]
  H --> S
```

A socket is a live connection. A room is a named group of connections. The server keeps a Map from room code to Game. Each Game owns one team's data. A future tournament coordinator can create separate games with the same seed and aggregate their results without sharing private events.

## State machine

```mermaid
stateDiagram-v2
  [*] --> LOBBY
  LOBBY --> ROUND_ACTIVE: host starts with 2 to 6 online
  ROUND_ACTIVE --> ROUND_RESULT: solved, exhausted or expired in rounds 1 to 4
  ROUND_RESULT --> ROUND_ACTIVE: host requests next round
  ROUND_ACTIVE --> FINISHED: round 5 ends
  FINISHED --> [*]
```

NEXT_ROUND is the host's next command. The server advances directly to active play in the same operation. It checks the previous round number, resets attempts, deals fresh hands and sets a deadline. The final snapshot retains round five's result. New players cannot enter after start.

## Typed Socket.IO contract

| Direction            | Event        | Data and purpose                                                                                             |
| -------------------- | ------------ | ------------------------------------------------------------------------------------------------------------ |
| Browser to server    | create, join | name, with code required for join                                                                            |
| Browser to server    | resume       | code, player id and private token                                                                            |
| Browser to server    | start, next  | start has no arguments, next carries the completed round                                                     |
| Browser to server    | submit       | round, four-character answer, requestId                                                                      |
| Server to individual | session      | code, id and 256-bit random token                                                                            |
| Server to room       | state        | code, host id, roster, phase, round, server time, deadline, wrong count, total and optional completed result |
| Server to individual | clues        | round and private lines                                                                                      |
| Server to submitter  | verdict      | boolean correctness for an accepted submission                                                               |
| Server to individual | problem      | validation or authorization message                                                                          |
| Server to room       | expired      | idle room removed                                                                                            |

Socket.IO's built-in connect and disconnect events drive recovery and presence. A single state snapshot carries lobby, start, round completion, score and game completion updates. That lets a reconnecting browser draw the current screen without replaying old events.

```mermaid
sequenceDiagram
  participant H as Host
  participant S as Server
  participant G as Guest
  H->>S: create
  S-->>H: session and lobby
  G->>S: join
  S-->>G: session and lobby
  S-->>H: updated lobby
  H->>S: start
  S-->>H: active state and host hand
  S-->>G: active state and guest hand
  G->>S: submit
  S-->>G: verdict
  S-->>H: result and score
  S-->>G: result and score
  H->>S: next
```

## Puzzle logic

Each room gets a randomly seeded five-puzzle deck. The generator shuffles digit positions and chooses four-character candidates from 0000 through 9999. Each puzzle has three linked sums, one signed difference, one parity test and one comparison. Each rule pairs a readable line with a predicate, a function that answers whether a candidate satisfies it.

The server filters all 10,000 strings against the complete rule set and requires one survivor. It rejects repeated answers within a deck. It distributes six rules by index modulo player count, then checks every hand for every supported team size. Each hand must leave at least two possibilities. Identical seeds reproduce the deck and order. Production clients cannot choose the seed.

## Timing, scoring and fairness

The client displays an estimate using the server's deadline and timestamp. The server checks its clock again when handling a submission. Even if the timeout callback runs late, an answer at or after the deadline fails. The first successful request closes the round synchronously. Repeating a player's request ID within the round cannot spend another attempt.

Remaining seconds are rounded up to match the countdown. With 31 seconds left and two previous misses the award is 100 + floor(50 × 31 / 60) − 20 = **105**. Expiry or a third miss gives zero. Five perfect rounds can total 750.

Zod validates untrusted input at runtime. Names are trimmed, normalized and compared case-insensitively. Session tokens stay out of the public view and are stored in sessionStorage per tab. Resuming replaces the previous socket. Room codes are invitations, not credentials for existing players. Shared updates use a room broadcast. Private clues target only the intended socket. The server limits entry requests to 40 per IP per 10 seconds, including at most 10 creations. Each player gets 10 submission requests per 10 seconds across rounds.

## Verification on Windows

Node 24.19.0, npm 11.17.0 and Git 2.46.2 were available.

| Command or check      | Observed outcome                                                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm.cmd run typecheck | Passed                                                                                                                                                                                |
| npm.cmd run lint      | Passed                                                                                                                                                                                |
| npm.cmd run format    | Prettier applied                                                                                                                                                                      |
| npm.cmd run build     | TypeScript and Vite passed, 58 modules transformed                                                                                                                                    |
| npm.cmd test          | 13 passed in two files, including a real 60-second expiry                                                                                                                             |
| GET /api/health       | HTTP success with ok true                                                                                                                                                             |
| npm.cmd run smoke     | Two isolated headless Edge contexts, desktop and 390 × 844 viewport. Joined, refreshed, combined clues, submitted one wrong guess, solved five rounds and verified both totals at 740 |

Six domain tests exercise leading zeroes, seed replay, uniqueness, distribution, score math, deadline rejection, duplicate requests, attempt limits and completion. Seven network tests exercise health, code uniqueness, membership, capacity, authorization, isolation, malformed submissions, scoring, transitions, reconnect, timeout, cleanup and throttling. The expiry test uses real time and then ages the room timestamp to check cleanup. A first attempt using fake network timers timed out. The final version keeps Socket.IO's heartbeat running.

Run the smoke command with Edge installed and the built app running. Set BASE_URL if using another address. The browser test derives the code from rendered clues. It has no access to the server's private deck.

## Limitations

- Rooms, tokens, timers and scores live in one process. Restarting loses them. Multiple instances would need shared state and coordinated writes.
- A sweep every 30 seconds removes rooms after 30 minutes without state updates. Disconnected seats remain reserved. All members must reconnect before advancing. There is no host transfer or kick action.
- Local HTTP is for development. No public deployment, TLS, accounts, distributed abuse controls or durable leaderboard. Shared IP limits can affect colleagues behind the same network.
- Puzzle numbers and positions vary within one family of rules. The six clues include cross-checks, so a subset of players may solve together. Deck validation runs synchronously on creation.
- Browser checks used Edge on Windows. Physical phones, high concurrency and unreliable mobile networks remain untested.

## Interview practice

**Why use TypeScript and Zod together?** TypeScript catches mistakes while coding. Zod checks actual messages from browsers, including clients that ignore our types.

**What is an authoritative server?** It decides which actions count. Editing a local timer or score cannot change the Game on the server.

**What does idempotency mean here?** Sending the same request twice cannot change attempts or points twice. The game remembers each player's request ID and checks phase and round.

**Why send a view instead of the whole game?** The Game contains tokens and future answers. The view explicitly picks fields safe for everyone in the room.

**Why keep the answer as text?** A numeric conversion would turn 0683 into 683. Four characters preserve the player's intended answer.

**Why test with separate clients?** Domain tests prove arithmetic and transitions. Independent sockets also catch messages sent to the wrong room or player.

## Day 2 plan

1. Add a tournament coordinator with synchronized seeds, separate team rooms and a score aggregation layer.
2. Add host recovery, abandoned-seat handling and durable results. Test concurrent finishes and network interruptions.
3. Expand clue families and improve the round recap. Verify real phones, touch accessibility and contrast.
4. Rehearse the demo and repeat build, tests and browser checks before the internal 30 December 2026 09:00 IST target. Official submission is at noon IST.
