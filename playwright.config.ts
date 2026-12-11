import { defineConfig } from "@playwright/test";
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  retries: 0,
  timeout: 45000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:8831" + base + "/",
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
    launchOptions: { chromiumSandbox: process.env.GITHUB_ACTIONS !== "true" },
  },
  webServer: {
    command: "node scripts/serve.mjs",
    url: "http://127.0.0.1:8831" + base + "/",
    reuseExistingServer: process.env.GITHUB_ACTIONS !== "true",
    timeout: 30000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 10000 },
  },
});
