import { defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
import process from "node:process";
import { readFileSync } from "node:fs";

const version = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;
const host = process.env.TAURI_DEV_HOST;

export default defineConfig(() => ({
  plugins: [sveltekit()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: {
    dedupe: ["svelte", "@tauri-apps/api", "@tauri-apps/plugin-notification", "@tauri-apps/plugin-haptics", "@tauri-apps/plugin-clipboard-manager", "@tauri-apps/plugin-dialog"],
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts"],
  },
  clearScreen: false,
  server: {
    port: 1470,
    strictPort: true,
    host: host || "127.0.0.1",
    hmr: host ? { protocol: "ws", host, port: 1471 } : undefined,
    fs: { allow: ["..", "../../fuwa-core"] },
    watch: { ignored: ["**/src-tauri/**"] },
  },
}));
