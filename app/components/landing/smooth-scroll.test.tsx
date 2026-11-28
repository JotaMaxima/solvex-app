// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubMatchMedia } from "./test-utils"; // keep first: stubs matchMedia for GSAP

const state = vi.hoisted(() => ({
  pathname: "/",
  instances: [] as Array<{
    raf: ReturnType<typeof vi.fn>;
    on: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  }>,
}));

vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));

vi.mock("lenis", () => ({
  default: vi.fn(function LenisMock() {
    const instance = { raf: vi.fn(), on: vi.fn(), destroy: vi.fn() };
    state.instances.push(instance);
    return instance;
  }),
}));

import Lenis from "lenis";
import { SmoothScroll } from "./smooth-scroll";

describe("SmoothScroll", () => {
  beforeEach(() => {
    state.pathname = "/";
    state.instances.length = 0;
    vi.mocked(Lenis).mockClear();
    stubMatchMedia(false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates exactly one Lenis instance on the landing", () => {
    render(<SmoothScroll />);
    expect(Lenis).toHaveBeenCalledTimes(1);
    expect(vi.mocked(Lenis).mock.calls[0][0]).toMatchObject({ autoRaf: false });
  });

  it("creates none on app screens so they keep native scroll", () => {
    state.pathname = "/split";
    render(<SmoothScroll />);
    expect(Lenis).not.toHaveBeenCalled();
  });

  it("creates none when the user prefers reduced motion", () => {
    stubMatchMedia(true);
    render(<SmoothScroll />);
    expect(Lenis).not.toHaveBeenCalled();
  });

  it("destroys the instance when leaving the landing", () => {
    const { rerender } = render(<SmoothScroll />);
    expect(state.instances).toHaveLength(1);
    state.pathname = "/vault";
    rerender(<SmoothScroll />);
    expect(state.instances[0].destroy).toHaveBeenCalledTimes(1);
    expect(Lenis).toHaveBeenCalledTimes(1);
  });

  it("destroys the instance on unmount", () => {
    const { unmount } = render(<SmoothScroll />);
    unmount();
    expect(state.instances[0].destroy).toHaveBeenCalledTimes(1);
  });
});
