import { defineConfig } from "vitest/config";

// Root config covers the Next.js app only; backend/ and agent/ have their own.
export default defineConfig({
  test: {
    include: ["app/**/*.test.ts"],
    environment: "node",
  },
});
