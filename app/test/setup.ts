// Shared setup for app tests. Logic tests run in node; component tests opt into
// the DOM with a `// @vitest-environment jsdom` comment at the top of the file.
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Node 25+ ships an experimental global `localStorage` getter that returns
// undefined without --localstorage-file and shadows jsdom's. Provide an
// in-memory Storage only when it is missing (CI on Node 22 is unaffected).
if (typeof window !== "undefined" && !window.localStorage) {
  const data = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  };
  Object.defineProperty(globalThis, "localStorage", {
    value: storage,
    configurable: true,
  });
}

afterEach(() => {
  cleanup();
  globalThis.localStorage?.clear();
});
