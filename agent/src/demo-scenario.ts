import { address, type Address } from "@solana/kit";
import { createSimulatedProgramClient } from "./simulated-program";
import { createMockSolvexClient, createMockStore, ModoExcedente, TipoBoveda } from "./solvex";

export const USDC = 1_000_000n;

export const W = {
  clienta: address("9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin"),
  lucia: address("4Nd1mBQtrMJVYVfKf2PJy9NZUZdTAsp7D4xWLs4gDB4T"),
  agente: address("8qbHbw2BbbTHBW1sbeqakYXVKRQM8Ne7pLK7m6CVfeR"),
  atacante: address("6dNA3Fz8Qm4K2hWBDqsUsJJq3uZfJbYzVk5VbXXxw2Mr"),
};

/**
 * SolarExchange agreement ready for `ejecutar_ruta`: Lucía's payee vault lets
 * the agent route only to her wallet, up to 500 USDC; the client pays 300 USDC
 * and Lucía already accepted.
 */
export async function escenarioAcuerdo(): Promise<{
  store: ReturnType<typeof createMockStore>;
  acuerdo: Address;
  ahora: bigint;
}> {
  const store = createMockStore();
  const ahora = 1_800_000_000n;
  const lucia = createMockSolvexClient({ signer: W.lucia, store });
  const { boveda } = await lucia.crearBoveda({
    id: 7n,
    tipo: TipoBoveda.SolarExchange,
    nombre: "Cobros Lucia",
    destinatario: W.lucia,
    montoMeta: 0n,
    vencimiento: 0n,
    diasGracia: 0,
    periodo: 0n,
    modoExcedente: ModoExcedente.SaldoFavor,
    miembros: [{ wallet: W.lucia, cuota: 0n }],
    agente: W.agente,
    destinosPermitidos: [W.lucia],
    montoMaximo: 500n * USDC,
  });
  const { acuerdo } = await createMockSolvexClient({ signer: W.clienta, store }).crearAcuerdo({
    id: 1n,
    cobrador: W.lucia,
    bovedaCobrador: boveda,
    monto: 300n * USDC,
    monedaOrigen: "EUR",
    monedaDestino: "USDC",
    plazo: ahora + 600n,
  });
  await lucia.aceptarAcuerdo({ acuerdo });
  return { store, acuerdo, ahora };
}

export const programaComo = (signer: Address, s: Awaited<ReturnType<typeof escenarioAcuerdo>>) =>
  createSimulatedProgramClient({ signer, store: s.store, ahora: () => s.ahora });
