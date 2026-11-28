// Shared setup for app tests. Logic tests run in node; component tests opt into
// the DOM with a `// @vitest-environment jsdom` comment at the top of the file.
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  cleanup();
});
