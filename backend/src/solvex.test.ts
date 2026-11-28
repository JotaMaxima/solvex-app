import { address } from "@solana/kit";
import { describe, expect, it } from "vitest";
import {
  createMockSolvexClient,
  getSolvexErrorMessage,
  ModoExcedente,
  SOLVEX_ERROR__NOT_IMPLEMENTED,
  SOLVEX_PROGRAM_ADDRESS,
  TipoBoveda,
} from "./solvex";

describe("shared Solvex contract", () => {
  it("re-exports the Codama client", () => {
    expect(SOLVEX_PROGRAM_ADDRESS).toBe("EWkGDpqcRYvbDvJJCofHND2UfEdfX5JkyGjvkjgMWR8W");
    expect(getSolvexErrorMessage(SOLVEX_ERROR__NOT_IMPLEMENTED)).toBe(
      "Instruction not implemented yet",
    );
  });

  it("re-exports the mock adapter for the liberar cron", async () => {
    const wallet = address("9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin");
    const client = createMockSolvexClient({ signer: wallet });
    const { boveda } = await client.crearBoveda({
      id: 1n,
      tipo: TipoBoveda.SolarSplit,
      nombre: "Depto 3B",
      destinatario: wallet,
      montoMeta: 1n,
      vencimiento: 0n,
      diasGracia: 3,
      periodo: 0n,
      modoExcedente: ModoExcedente.Reintegrar,
      miembros: [{ wallet, cuota: 1n }],
    });
    await expect(client.liberar({ boveda })).resolves.toHaveProperty("signature");
  });
});
