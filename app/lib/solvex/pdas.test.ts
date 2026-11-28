import { address } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { findPoliticaPda as generatedPolitica, findReglaPda } from "../../generated/solvex";
import { findBovedaAddress, findPoliticaAddress, findReglaRepartoAddress } from "./pdas";

const wallet = address("9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin");

describe("pdas", () => {
  it("matches the Codama-generated Politica PDA", async () => {
    const boveda = await findBovedaAddress(wallet, 1n);
    const [expected] = await generatedPolitica({ boveda });
    expect(await findPoliticaAddress(boveda)).toBe(expected);
  });

  it("matches the Codama-generated ReglaReparto PDA", async () => {
    const [expected] = await findReglaPda({ owner: wallet });
    expect(await findReglaRepartoAddress(wallet)).toBe(expected);
  });

  it("derives a different Boveda per id", async () => {
    expect(await findBovedaAddress(wallet, 1n)).not.toBe(await findBovedaAddress(wallet, 2n));
  });
});
