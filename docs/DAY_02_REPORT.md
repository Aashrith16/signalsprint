# SignalSprint • Day 2 report

28 December 2026 · Windows 11 · Node 24.19.0 · npm 11.17.0

## Gameplay and architecture

Quick Play retains the Day 1 cooperative game. Tournament adds one non-playing organizer and 4–32 competitors. The organizer starts the event and advances rounds. Participants enter via a six-character code, invitation URL or QR code generated locally from the browser origin.

- **server/tournament.ts** coordinates the roster, common clock, reveal and standings. It assigns entrants in join order across max(2, ceiling(players / 4)) teams. Names and colors stay in original team order. The lobby recalculates assignments on changes. At start each team has 2–4 members and sizes differ by at most one. The underlying engine supports 2–6.
- **server/game.ts** retains the individual team state machine, request IDs, attempts and scoring. Each team has its own Game and shares the coordinator’s seeded five-puzzle deck. Team membership comes from the authenticated connection.
- **server/puzzles.ts** combines a sum and signed difference with linked sums, signed differences or doubled digits. Ordering and parity provide cross-checks. Candidates preserve leading zeroes. Exhaustive validation requires exactly one combined solution and at least two candidates for each private hand for every team size from two to six.
- **server/app.ts** serves the built client, health check and SPA navigation. Socket.IO publishes individualized tournament snapshots. Public fields include roster, scores, solve counts, misses and finish status. Hands travel separately to the intended socket. The organizer receives no hand.
- **client/** provides the Midnight Pulse interface, original lock illustration, local fonts, reduced motion, help dialog, status indicators, invitation controls, live lobby, circular countdown, private clues, leaderboard and championship summary. QR links use the current origin. Clipboard failure displays the text for manual copying.

## Fairness and recovery

The coordinator sets one deadline. Early finishers stop submitting and wait. Only after all teams finish or the server deadline passes does the coordinator include a solution. One global timer closes unresolved games at zero and preserves earlier scores. Round five ends the tournament.

Score = 100 + floor(50 × remaining seconds / 60) − 10 × prior wrong attempts. Remaining seconds round up. Three misses or expiry gives zero. Rank by cumulative points descending, rounds solved descending, total misses ascending, then original team index ascending. The final fallback is deterministic and favors the earlier team in an exact tie.

A 256-bit session token in sessionStorage restores the same player or organizer on refresh. A replacement connection disconnects the old one. The timer continues during outages. Hosts can remove offline guests before play. After starting, everyone must reconnect before the next round. There is no automatic host transfer.

Zod validates input. A submitted team override is rejected. Host checks, socket ownership, phase, round number, deadline and duplicate IDs guard changes. Limits per ten seconds include 120 connections, 40 entries, 10 creations and 100 resumes per observed address, 80 handled events per socket and 10 submissions per player. Idle rooms expire after 30 minutes, checked twice a minute.

## Verification

| Check                                      | Observed result                                                                                                                                                       |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm.cmd run lint and npm.cmd run typecheck | Passed                                                                                                                                                                |
| npm.cmd run build                          | Server compiled and Vite built the frontend                                                                                                                           |
| npm.cmd test                               | 20 tests passed across three files including all 13 Day 1 cases                                                                                                       |
| npm.cmd run smoke                          | Two Edge contexts solved five Quick Play rounds with refresh and one miss, scoring 740                                                                                |
| npm.cmd run championship                   | One organizer and four competitors completed five rounds across five isolated Edge contexts. Nova beat Orbit 749 to 699. Zero console or page errors on the final run |
| npm.cmd run load                           | 33 WebSocket clients connected, 32 successful joins, 32 private hands and eight teams solved one round. No recorded errors. Local run took 135 ms                     |
| Local HTTP                                 | /api/health returned ok true and /play returned HTTP 200                                                                                                              |

Socket tests cover malformed submissions, host authorization and recovery, invalid tokens, room isolation, private delivery, early finish, shared reveal and real Quick Play and tournament expiry. Domain tests check all tournament roster sizes, offline seat removal, independent attempts, seeded fairness, ranking priorities, winner selection and rejection of stale actions.

The tournament browser test decoded the displayed QR image with jsQR, verified its link and opened it in four separate sessions. It refreshed the organizer and a competitor, solved from displayed hands, waited for the second team, checked the global result and verified the same champion everywhere. A browser run exposed a blocked inline font. Vite now emits separate local assets and the repeat passed.

Desktop, 768 × 1024 tablet, 360 × 800 and 390 × 844 phone viewports were exercised in Edge. Captured layouts passed horizontal overflow checks. Screenshots are full-page and may be taller than the viewport. See [all 16 screenshots](screenshots/), including [home](screenshots/home.png), [tablet lobby](screenshots/tablet-lobby.png), [phone arena](screenshots/phone-arena.png), [organizer](screenshots/live.png) and [championship](screenshots/championship.png).

The load script uses a temporary loopback server and a server-side test answer for eight submissions. Its elapsed time covers one synthetic local run. It measures neither Internet latency nor sustained production capacity. Physical phone cameras, mobile browsers, Wi-Fi and public hosting remain unverified.

## Local startup

From PowerShell in a fresh checkout with Node 24 and npm 11 installed, run

```powershell
Set-Location D:\SignalSprint
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Open http://127.0.0.1:3001. For subsequent runs with the same build only the start command is needed. Use a second terminal for browser scripts. Stop a foreground server with Ctrl+C.

## Trusted Wi-Fi test

Use another port to keep the local demo running. Connect the PC and phone to the same trusted network. In a fresh PowerShell window run

```powershell
Set-Location D:\SignalSprint
ipconfig
$env:HOST = '0.0.0.0'
$env:PORT = '3002'
npm.cmd start
```

Find the active Wi-Fi adapter's IPv4 address. On the PC open http://<PC-IPv4>:3002 with the actual address substituted. Create the room there so its QR points to the PC. Scan with the phone or enter the same URL and code. Keep the firewall enabled. If blocked, check private-network permissions and wireless client isolation with the network owner. Stop the test with Ctrl+C and close that terminal. Local HTTP is unencrypted.

## Deployment handoff

1. After publication is authorized, make the reviewed commit available to Render via a connected repository. No remote or deployment was created in this phase.
2. Review [render.yaml](../render.yaml) using the [Render Blueprint reference](https://render.com/docs/blueprint-spec). Select one Node web service and review the hosting plan before provisioning.
3. Use Node 24, HOST=0.0.0.0 and the provider’s PORT. Build with `npm ci --include=dev && npm run build`. Start with `npm start`. Configure /api/health.
4. Verify HTTPS, Socket.IO connections, QR origin, reconnect, both game modes and final rankings before distributing the URL. Browser scripts accept BASE_URL without a trailing slash.
5. Keep one process. Rooms, scores, limits and sessions live in memory and disappear on restart or redeploy. Proxy addresses can cause shared rate limits. Validate those limits in the target environment. There are no durable accounts, persistent standings or distributed session storage.

## Short demonstration

- Create a tournament. Use **Open join link** four times from the lobby with different names. Check two balanced teams.
- Start and compare one pair of teammates’ hands. Refresh the organizer and one competitor.
- Combine the sum and difference for the same two letters, then use the linked equations to recover the other digits in A–D order.
- Solve with Nova first. Show the waiting state and organizer leaderboard. Give Orbit a miss and then solve. Confirm the reveal.
- Advance from the organizer screen. Complete five rounds and compare final rankings. Use Quick Play for a shorter cooperative example.
