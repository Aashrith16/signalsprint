import { createApp } from "./app.js";
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile();
const port = Number(process.env.PORT || 3001);
createApp().http.listen(port, "127.0.0.1", () =>
  console.log("SignalSprint http://127.0.0.1:" + port),
);
