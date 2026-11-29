import { defineConfig } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./tests",
  timeout: 2 * 60_000,
  use: { baseURL, trace: "retain-on-failure" },
  // Starts the app on the mock adapter unless E2E_BASE_URL points at a running one.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npm run dev", cwd: "..", url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
