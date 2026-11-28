import { defineConfig } from "vitest/config";

// Root config covers the Next.js app only; backend/ and agent/ have their own.
// Logic tests run in node; component tests (`*.test.tsx`) opt into jsdom with a
// `// @vitest-environment jsdom` comment.
export default defineConfig({
  test: {
    include: ["app/**/*.test.{ts,tsx}"],
    environment: "node",
    setupFiles: ["app/test/setup.ts"],
  },
});
