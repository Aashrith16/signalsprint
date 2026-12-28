# SignalSprint release verification

29 December 2026 · [Public source](https://github.com/Aashrith16/signalsprint) · [Tested application commit](https://github.com/Aashrith16/signalsprint/commit/4a62d7bcc61fbe3bc889dfdf932a88eab5813bb0)

**Release status** — [Play SignalSprint](https://signalsprint.onrender.com) · [Health](https://signalsprint.onrender.com/api/health). Public source and hosted demo verified. Ready for submission. Physical phone testing remains open. The [latest main commit](https://github.com/Aashrith16/signalsprint/commits/main/) includes documentation updates after the tested application commit.

## Gameplay and recovery

Quick Play supports 2–6 people. Tournament supports 4–32 competitors plus an organizer. Browser clients share a server clock and solve private clues over five rounds. Each team has its own attempts and points. Only the global round end reveals a tournament solution.

The organizer can start when the full roster is online. Offline guests may be removed before play. After each tournament round, the organizer can advance immediately if everyone is present. Otherwise the server permits continuation 20 seconds after the result, even if someone disconnects repeatedly. The organizer decides when to proceed.

An offline seat retains its own private hand. Returning in the same tab restores the current round with its original deadline. No hand is reassigned. Remaining players can submit with the information available. If they cannot solve, timeout or three misses awards zero as usual. Quick Play still requires all participants online to advance. There is no organizer migration.

## Local verification

| Check                                                      | Result                                                                                                                                              |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm.cmd run lint, npm.cmd run typecheck, npm.cmd run build | Passed                                                                                                                                              |
| npm.cmd test                                               | 21 passed, 0 failed, 3 files, 125.89 seconds including two live expiry tests                                                                        |
| npm.cmd run smoke                                          | Two Edge sessions completed five rounds, guest refresh and penalty. 739 points, no console or page errors                                           |
| npm.cmd run championship                                   | Five Edge contexts, QR decoded and join URL matched, organizer and player refresh, offline wait and mid-round return. Nova won, zero browser errors |
| npm.cmd run load                                           | 33 independent connections including organizer, 32 joins, 32 hands, 8 teams solved, zero errors in 958 ms on loopback                               |
| HTTP                                                       | Local health returned ok and SPA navigation to /demo returned 200                                                                                   |
| GitHub                                                     | Anonymous HTTP 200, public repository and matching main SHA verified                                                                                |

The browser checks cover 360 × 800, 390 × 844, tablet and desktop viewports, overflow checks, and opening and dismissing help by keyboard. See the [17 captured screens](screenshots/), including the [reconnect state](screenshots/reconnect.png). Screenshots were refreshed against the public service. The invitation codes are examples from completed sessions. The load check is a single synthetic round with server-side test access. It does not measure sustained capacity or network latency.

## Security and packaging

Server checks enforce membership, host actions, team selection, deadline, attempts and duplicate protection. Session tokens are private and reconnect replaces the previous connection. Public game snapshots exclude hands and active solutions. The release review checked tracked paths, historical content and published identity metadata. No credentials were identified by those checks. Public commits use GitHub noreply addresses. The two historical code snapshots were preserved with sanitized metadata.

npm audit reported zero known vulnerabilities. npm ci dry-run accepted the lockfile. Environment files and local keys are ignored. [Third-party notices](../client/public/notices.txt) include the local fonts, Lucide icons and QR library. This is a targeted release review, not an independent security audit.

## Deployment and phone checks

The [Render configuration](../render.yaml) targets one free Node web service with HOST=0.0.0.0 and the platform PORT. Use `npm ci --include=dev && npm run build`, `npm start` and /api/health. In-memory rooms and scores disappear on restart. There is no shared state across instances. A free service can cold-start after idle periods.

Render Free served the production build over HTTPS. Anonymous health returned ok and /demo returned 200. The first public tournament test exposed delayed disconnect visibility. The browser now disconnects on page exit and reconnects when restored from the back-forward cache. Socket.IO uses a four-second heartbeat and a 6.5-second timeout. Silent network drops can still take time to appear.

Both browser scripts passed against https://signalsprint.onrender.com after that fix. Two independent sessions finished Quick Play at 734 points. In the five-session tournament Nova won 744–693. The tests checked live membership, private hands, submissions, scores, the invitation QR against the public origin, refresh, organizer controls, the 20-second wait and a competitor returning in the next round. No console or page errors or localhost requests were recorded. Scores vary with elapsed time.

To repeat the public checks from PowerShell with Edge installed, use

```powershell
$env:BASE_URL = 'https://signalsprint.onrender.com'
$env:CAPTURE_DIR = 'test-results/live'
npm.cmd run smoke
npm.cmd run championship
```

The final documentation commit is identified by the [release tag](https://github.com/Aashrith16/signalsprint/commit/signalsprint-v1). Run `git rev-parse signalsprint-v1` in a clone to obtain its full ID.

For a physical device check, create Quick Play on a laptop at the hosted URL. Scan its QR code using a phone on mobile data. Verify the same six-character code and join under another name. Start on the laptop, compare the two private hands, refresh the phone and confirm the same hand and continuing timer. Submit a solution from the phone and compare scores. Repeat with four competitors and a separate tournament organizer.
