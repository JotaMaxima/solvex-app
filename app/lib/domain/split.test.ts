import type { Address } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { previewSplit, validateSplitRule } from "./split";

const POOL = "11111111111111111111111111111112" as Address;
const GOAL = "11111111111111111111111111111113" as Address;
const WALLET = "11111111111111111111111111111114" as Address;

describe("split rule (ReglaReparto)", () => {
  it("accepts destinations that add up to 100%", () => {
    expect(
      validateSplitRule([
        { destino: POOL, bps: 4_000 },
        { destino: GOAL, bps: 2_000 },
        { destino: WALLET, bps: 4_000 },
      ])
    ).toEqual({ ok: true });
  });

  it("rejects rules that do not add up to 100%", () => {
    expect(validateSplitRule([{ destino: POOL, bps: 4_000 }])).toEqual({
      ok: false,
      error: "Percentages must add up to 100% (now 40%).",
    });
  });

  it("rejects more than 4 destinations", () => {
    const five = Array.from({ length: 5 }, () => ({
      destino: POOL,
      bps: 2_000,
    }));
    expect(validateSplitRule(five)).toEqual({
      ok: false,
      error: "At most 4 destinations.",
    });
  });

  it("rejects empty rules, zero shares and repeated destinations", () => {
    expect(validateSplitRule([]).ok).toBe(false);
    expect(
      validateSplitRule([
        { destino: POOL, bps: 10_000 },
        { destino: GOAL, bps: 0 },
      ])
    ).toEqual({
      ok: false,
      error: "Every destination needs a share above 0%.",
    });
    expect(
      validateSplitRule([
        { destino: POOL, bps: 5_000 },
        { destino: POOL, bps: 5_000 },
      ])
    ).toEqual({ ok: false, error: "Each destination can appear only once." });
  });

  it("previews how an incoming payment is split, without losing base units", () => {
    const parts = previewSplit(100n, [
      { destino: POOL, bps: 3_333 },
      { destino: GOAL, bps: 3_333 },
      { destino: WALLET, bps: 3_334 },
    ]);
    expect(parts.map((p) => p.amount)).toEqual([33n, 33n, 34n]);
    expect(parts.reduce((s, p) => s + p.amount, 0n)).toBe(100n);
  });

  it("splits 300 USDC as 40% pool / 20% goal / 40% wallet", () => {
    const parts = previewSplit(300_000_000n, [
      { destino: POOL, bps: 4_000 },
      { destino: GOAL, bps: 2_000 },
      { destino: WALLET, bps: 4_000 },
    ]);
    expect(parts.map((p) => p.amount)).toEqual([
      120_000_000n,
      60_000_000n,
      120_000_000n,
    ]);
  });
});
