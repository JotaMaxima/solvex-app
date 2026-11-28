import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated Codama files:
    "app/generated/**",
    // Other areas lint themselves (or are not JS):
    "anchor/**",
    "backend/**",
    "agent/**",
    "e2e/**",
    // Agent tooling:
    ".agents/**",
    ".claude/**",
  ]),
]);

export default eslintConfig;
