import { address, createNoopSigner, type Instruction, type Rpc, type GetAccountInfoApi } from "@solana/kit";
import { describe, expect, it } from "vitest";
import {
  APORTAR_DISCRIMINATOR,
  CREAR_BOVEDA_DISCRIMINATOR,
  ModoExcedente,
  SOLVEX_PROGRAM_ADDRESS,
  TipoBoveda,
} from "../../generated/solvex";
import { createKitSolvexClient } from "./kit-client";
import { findBovedaAddress } from "./pdas";

const wallet = address("9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin");
const mint = address("Gh9ZwEmdLJ8DscKNTkTqPbNwLNNBjuSzaG9Vp2KGtKJr");

function setup() {
  const sent: Instruction[][] = [];
  const client = createKitSolvexClient({
    // Writes below never read accounts, so the RPC is never called.
    rpc: {} as Rpc<GetAccountInfoApi>,
    signer: createNoopSigner(wallet),
    mint,
    send: async (instructions) => {
      sent.push(instructions);
      return "sig";
    },
  });
  return { client, sent };
}

const startsWith = (data: Uint8Array | undefined, prefix: Uint8Array) =>
  Array.from(data?.slice(0, prefix.length) ?? []).join() === Array.from(prefix).join();

describe("createKitSolvexClient", () => {
  it("builds crear_boveda for the Solvex program with the derived Boveda PDA", async () => {
    const { client, sent } = setup();
    const result = await client.crearBoveda({
      id: 1n,
      tipo: TipoBoveda.SolarVault,
      nombre: "Notebook",
      destinatario: wallet,
      montoMeta: 900_000_000n,
      vencimiento: 0n,
      diasGracia: 0,
      periodo: 0n,
      modoExcedente: ModoExcedente.Reintegrar,
      miembros: [{ wallet, cuota: 900_000_000n }],
    });

    const [ix] = sent[0];
    expect(result.boveda).toBe(await findBovedaAddress(wallet, 1n));
    expect(ix.programAddress).toBe(SOLVEX_PROGRAM_ADDRESS);
    expect(startsWith(ix.data as Uint8Array, CREAR_BOVEDA_DISCRIMINATOR)).toBe(true);
    expect(ix.accounts?.[1].address).toBe(result.boveda);
  });

  it("builds aportar signed by the bound wallet", async () => {
    const { client, sent } = setup();
    const boveda = await findBovedaAddress(wallet, 1n);
    await client.aportar({ boveda, monto: 1n });

    const [ix] = sent[0];
    expect(startsWith(ix.data as Uint8Array, APORTAR_DISCRIMINATOR)).toBe(true);
    expect(ix.accounts?.[0].address).toBe(wallet);
  });
});
