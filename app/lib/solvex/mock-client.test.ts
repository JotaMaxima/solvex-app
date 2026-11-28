import { address } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { EstadoAcuerdo, EstadoBoveda, ModoExcedente, TipoBoveda } from "../../generated/solvex";
import { createMockSolvexClient, createMockStore } from "./mock-client";

const lucia = address("9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin");
const tomas = address("4Nd1mBQtrMJVYVfKf2PJy9NZUZdTAsp7D4xWLs4gDB4T");
const owner = address("7EYnhQoR9YM3N7UoaKRoA44Uy8JeaZV3qyouov87awMs");

function crearDepto3B(client: ReturnType<typeof createMockSolvexClient>) {
  return client.crearBoveda({
    id: 1n,
    tipo: TipoBoveda.SolarSplit,
    nombre: "Depto 3B",
    destinatario: owner,
    montoMeta: 300_000_000n,
    vencimiento: 0n,
    diasGracia: 3,
    periodo: 0n,
    modoExcedente: ModoExcedente.Reintegrar,
    miembros: [
      { wallet: lucia, cuota: 150_000_000n },
      { wallet: tomas, cuota: 150_000_000n },
    ],
  });
}

describe("createMockSolvexClient", () => {
  it("records contributions from several wallets on a shared store", async () => {
    const store = createMockStore();
    const asLucia = createMockSolvexClient({ signer: lucia, store });
    const asTomas = createMockSolvexClient({ signer: tomas, store });

    const { boveda } = await crearDepto3B(asLucia);
    await asLucia.aportar({ boveda, monto: 100_000_000n });
    await asTomas.aportar({ boveda, monto: 50_000_000n });

    const state = await asTomas.getBoveda(boveda);
    expect(state?.data.totalAportado).toBe(150_000_000n);
    expect(state?.data.miembros.map((m) => m.aportado)).toEqual([100_000_000n, 50_000_000n]);
  });

  it("rejects a second liberar", async () => {
    const client = createMockSolvexClient({ signer: lucia });
    const { boveda } = await crearDepto3B(client);

    await client.liberar({ boveda });
    expect((await client.getBoveda(boveda))?.data.estado).toBe(EstadoBoveda.Liberada);
    await expect(client.liberar({ boveda })).rejects.toThrow("not active");
  });

  it("applies a recipient change only after every member approves", async () => {
    const store = createMockStore();
    const asLucia = createMockSolvexClient({ signer: lucia, store });
    const asTomas = createMockSolvexClient({ signer: tomas, store });
    const { boveda } = await crearDepto3B(asLucia);

    await asLucia.proponerDestinatario({ boveda, nuevoDestinatario: tomas });
    expect((await asLucia.getBoveda(boveda))?.data.destinatario).toBe(owner);

    await asTomas.aprobarDestinatario({ boveda });
    expect((await asLucia.getBoveda(boveda))?.data.destinatario).toBe(tomas);
  });

  it("walks an Acuerdo through create, accept, route and delivery", async () => {
    const store = createMockStore();
    const pagador = createMockSolvexClient({ signer: tomas, store });
    const cobrador = createMockSolvexClient({ signer: lucia, store });
    const agente = createMockSolvexClient({ signer: owner, store });

    const { acuerdo } = await pagador.crearAcuerdo({
      id: 1n,
      cobrador: lucia,
      bovedaCobrador: owner,
      monto: 300_000_000n,
      monedaOrigen: "EUR",
      monedaDestino: "ARS",
      plazo: 0n,
    });
    await cobrador.aceptarAcuerdo({ acuerdo });
    await agente.ejecutarRuta({ acuerdo, rutaId: "sepa-eurc-usdc-cvu", destino: lucia });
    expect((await cobrador.getAcuerdo(acuerdo))?.data.estado).toBe(EstadoAcuerdo.RutaRegistrada);

    await cobrador.confirmarEntrega({ acuerdo });
    expect(await cobrador.getAcuerdo(acuerdo)).toBeNull();
  });
});
