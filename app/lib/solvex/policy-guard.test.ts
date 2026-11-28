import { describe, expect, it } from "vitest";
import {
  SOLVEX_ERROR__DESTINATION_NOT_ALLOWED,
  SOLVEX_ERROR__UNAUTHORIZED,
  TipoBoveda,
  ModoExcedente,
} from "../../generated/solvex";
import { ProgramRuleError } from "../tx";
import { createMockSolvexClient, createMockStore } from "./mock-client";
import { withMockPolicyGuard } from "./policy-guard";
import { PERSONAS } from "./personas";

const { lucia, clienta, agente, atacante } = PERSONAS;

async function setup() {
  const store = createMockStore();
  const as = (signer: (typeof PERSONAS)[keyof typeof PERSONAS]) =>
    withMockPolicyGuard(
      createMockSolvexClient({ signer: signer.address, store }),
      store
    );
  const { boveda } = await as(lucia).crearBoveda({
    id: 1n,
    tipo: TipoBoveda.SolarExchange,
    nombre: "Lucia cobros",
    destinatario: lucia.address,
    montoMeta: 0n,
    vencimiento: 0n,
    diasGracia: 0,
    periodo: 0n,
    modoExcedente: ModoExcedente.Reintegrar,
    miembros: [{ wallet: lucia.address, cuota: 0n }],
    agente: agente.address,
    destinosPermitidos: [lucia.address],
    montoMaximo: 1_000_000_000n,
  });
  const { acuerdo } = await as(clienta).crearAcuerdo({
    id: 1n,
    cobrador: lucia.address,
    bovedaCobrador: boveda,
    monto: 300_000_000n,
    monedaOrigen: "EUR",
    monedaDestino: "USDC",
    plazo: 10n ** 12n,
  });
  return { as, acuerdo, store };
}

describe("mock confirm delivery applies the payee's split rule", () => {
  it("adds each share to the destination vault and to the payee's member balance", async () => {
    const { as, acuerdo, store } = await setup();
    const { boveda: pool } = await as(lucia).crearBoveda({
      id: 2n,
      tipo: TipoBoveda.SolarSplit,
      nombre: "Depto 3B",
      destinatario: atacante.address,
      montoMeta: 300_000_000n,
      vencimiento: 0n,
      diasGracia: 0,
      periodo: 0n,
      modoExcedente: ModoExcedente.Reintegrar,
      miembros: [{ wallet: lucia.address, cuota: 100_000_000n }],
    });
    await as(lucia).crearRegla({
      destinos: [
        { destino: pool, bps: 4_000 },
        { destino: lucia.address, bps: 6_000 },
      ],
    });
    await as(lucia).aceptarAcuerdo({ acuerdo });
    await as(agente).ejecutarRuta({
      acuerdo,
      rutaId: "sepa-eurc-usdc-wallet",
      destino: lucia.address,
    });
    await as(lucia).confirmarEntrega({ acuerdo });
    const b = store.bovedas.get(pool)!;
    expect(b.totalAportado).toBe(120_000_000n);
    expect(b.miembros[0].aportado).toBe(120_000_000n);
    expect(store.acuerdos.has(acuerdo)).toBe(false);
  });

  it("only the payee can confirm delivery", async () => {
    const { as, acuerdo } = await setup();
    await expect(
      as(agente).confirmarEntrega({ acuerdo })
    ).rejects.toMatchObject({
      code: SOLVEX_ERROR__UNAUTHORIZED,
    });
  });
});

describe("mock policy guard (mirrors the program's Politica checks)", () => {
  it("lets the agent register a route to an allowed destination", async () => {
    const { as, acuerdo } = await setup();
    await expect(
      as(agente).ejecutarRuta({
        acuerdo,
        rutaId: "sepa-eurc-usdc-wallet",
        destino: lucia.address,
      })
    ).resolves.toMatchObject({ signature: expect.stringMatching(/^mock-tx-/) });
  });

  it("rejects a route to a wallet outside the allow-list", async () => {
    const { as, acuerdo } = await setup();
    const attempt = as(agente).ejecutarRuta({
      acuerdo,
      rutaId: "x",
      destino: atacante.address,
    });
    await expect(attempt).rejects.toBeInstanceOf(ProgramRuleError);
    await expect(attempt).rejects.toMatchObject({
      code: SOLVEX_ERROR__DESTINATION_NOT_ALLOWED,
    });
  });

  it("rejects a route registered by anyone other than the agent", async () => {
    const { as, acuerdo } = await setup();
    await expect(
      as(atacante).ejecutarRuta({
        acuerdo,
        rutaId: "x",
        destino: lucia.address,
      })
    ).rejects.toMatchObject({ code: SOLVEX_ERROR__UNAUTHORIZED });
  });
});
