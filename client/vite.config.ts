import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default defineConfig(({ mode }) => {
  const target =
    "http://127.0.0.1:" + (loadEnv(mode, process.cwd(), "").PORT || 3001);
  return {
    build: { assetsInlineLimit: 0 },
    plugins: [react(), tailwind()],
    server: {
      host: "127.0.0.1",
      proxy: { "/api": target, "/socket.io": { target, ws: true } },
    },
  };
});
