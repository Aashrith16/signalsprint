# SignalSprint

Day 1 of Sowaka’s cooperative workplace game. Two to six colleagues combine private clues to solve five four-digit codes. One room represents one team. Tournament play is planned for Day 2.

Use Node 24 and npm 11. In PowerShell from the repository root, run

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Open [Quick Play](http://127.0.0.1:3001) in a regular window and an InPrivate window. Create a room, then join it with another name. The host starts and advances rounds. Use the same tab to reconnect. Restarting the server loses all rooms.

For development, stop the built server and run `npm.cmd run dev`. Use the Vite URL (normally http://127.0.0.1:5173). Copy .env.example to .env to change the backend port.

Run `npm.cmd test` (includes a real minute), `npm.cmd run typecheck`, `npm.cmd run lint` and `npm.cmd run format`. With the built server running and Microsoft Edge installed, run `npm.cmd run smoke`.

See the [Day 1 report](docs/DAY_01_REPORT.md) for architecture, demo steps, checks and limitations.
