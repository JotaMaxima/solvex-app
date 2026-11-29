import { defineConfig } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const ready = process.env.SOLVEX_TESTIDS === "published";

export default defineConfig({
  testDir: "./tests",
  timeout: 5 * 60_000,
  use: { baseURL, trace: "retain-on-failure" },
  // Start the Next.js app only when the demo spec can actually run.
  webServer: ready && !process.env.E2E_BASE_URL
    ? { command: "npm run dev", cwd: "..", url: baseURL, reuseExistingServer: true, timeout: 120_000 }
    : undefined,
});
