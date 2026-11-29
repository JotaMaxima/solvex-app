import { vi } from "vitest";

/** Stubs window.matchMedia; `reduced` controls prefers-reduced-motion. */
export function stubMatchMedia(reduced: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("no-preference")
        ? !reduced
        : query.includes("prefers-reduced-motion")
          ? reduced
          : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
  );
}

// GSAP plugins call matchMedia when they are registered at import time, so the
// stub must exist as soon as this module is imported (import it first).
stubMatchMedia(false);
