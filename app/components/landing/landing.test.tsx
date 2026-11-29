// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubMatchMedia } from "./test-utils"; // keep first: stubs matchMedia for GSAP
import { Landing } from "./landing";

describe("Landing", () => {
  beforeEach(() => stubMatchMedia(true));
  afterEach(() => vi.unstubAllGlobals());

  it("presents the three products", () => {
    render(<Landing />);
    for (const name of ["SolarSplit", "SolarVault", "SolarExchange"]) {
      expect(
        screen.getByRole("heading", { name, level: 3 })
      ).toBeInTheDocument();
    }
  });

  it("links each product and the primary CTA to its app screen", () => {
    render(<Landing />);
    const primary = screen.getAllByRole("link", { name: "Open the app" });
    expect(primary.length).toBeGreaterThan(0);
    for (const link of primary) expect(link).toHaveAttribute("href", "/split");
    expect(
      screen.getByRole("link", { name: "Open SolarSplit" })
    ).toHaveAttribute("href", "/split");
    expect(
      screen.getByRole("link", { name: "Open SolarVault" })
    ).toHaveAttribute("href", "/vault");
    expect(
      screen.getByRole("link", { name: "Open SolarExchange" })
    ).toHaveAttribute("href", "/exchange");
  });

  it("shows the Solvex wordmark in the header", () => {
    render(<Landing />);
    const header = screen.getByRole("banner");
    expect(within(header).getByText("Solvex")).toBeInTheDocument();
  });

  it("explains how the products connect and states the limits", () => {
    render(<Landing />);
    expect(screen.getByText(/Lucía/)).toBeInTheDocument();
    expect(screen.getByText(/licensed provider/i)).toBeInTheDocument();
  });

  it("leaves content visible when the user prefers reduced motion", () => {
    const { container } = render(<Landing />);
    const hidden = container.querySelectorAll(
      '[style*="opacity: 0"], [style*="visibility: hidden"]'
    );
    expect(hidden).toHaveLength(0);
  });
});
