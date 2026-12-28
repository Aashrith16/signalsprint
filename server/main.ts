import { createApp } from "./app.js";
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile();
const port = Number(process.env.PORT || 3001);
const host =
  process.env.HOST ||
  (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");
createApp().http.listen(port, host, () =>
  console.log("SignalSprint http://" + host + ":" + port),
);
