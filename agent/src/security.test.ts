import { describe, expect, it } from "vitest";
import { restringirAlAgente } from "./agent-chain";
import { codigoDeError } from "./simulated-program";
import {
  EstadoAcuerdo,
  SOLVEX_ERROR__AGREEMENT_NOT_ACCEPTED,
  SOLVEX_ERROR__AMOUNT_EXCEEDS_LIMIT,
  SOLVEX_ERROR__DESTINATION_NOT_ALLOWED,
  SOLVEX_ERROR__UNAUTHORIZED,
  createMockSolvexClient,
} from "./solvex";
import { USDC, W, escenarioAcuerdo, programaComo } from "./demo-scenario";

const RUTA = "sepa-eurc-usdc-wallet";

async function rechazo(promesa: Promise<unknown>) {
  try {
    await promesa;
  } catch (error) {
    return codigoDeError(error);
  }
  throw new Error("expected the program to reject the transaction");
}

describe("restringirAlAgente", () => {
  it("exposes only ejecutar_ruta and reads: no confirmar_entrega and no instruction that moves funds", async () => {
    const s = await escenarioAcuerdo();
    const chain = restringirAlAgente(programaComo(W.agente, s));

    expect(Object.keys(chain).sort()).toEqual(["ejecutarRuta", "getAcuerdo", "signerAddress"]);
    expect(Object.isFrozen(chain)).toBe(true);
    for (const prohibida of ["confirmarEntrega", "reembolsarAcuerdo", "aportar", "retirar", "liberar", "repartirCobro"]) {
      expect(chain).not.toHaveProperty(prohibida);
    }
  });
});

describe("simulated program: ejecutar_ruta", () => {
  it("registers the route in the Acuerdo without moving funds when the destination is allowed", async () => {
    const s = await escenarioAcuerdo();
    const antes = structuredClone(s.store.acuerdos.get(s.acuerdo)!);

    await programaComo(W.agente, s).ejecutarRuta({ acuerdo: s.acuerdo, rutaId: RUTA, destino: W.lucia });

    const despues = s.store.acuerdos.get(s.acuerdo)!;
    expect(despues).toMatchObject({ rutaId: RUTA, estado: EstadoAcuerdo.RutaRegistrada, monto: antes.monto });
    expect(despues.destino).toEqual({ __option: "Some", value: W.lucia });
  });

  it("rejects a destination outside the Politica and leaves the Acuerdo untouched", async () => {
    const s = await escenarioAcuerdo();
    const antes = structuredClone(s.store.acuerdos.get(s.acuerdo));

    const codigo = await rechazo(
      programaComo(W.agente, s).ejecutarRuta({ acuerdo: s.acuerdo, rutaId: RUTA, destino: W.atacante }),
    );

    expect(codigo).toBe(SOLVEX_ERROR__DESTINATION_NOT_ALLOWED);
    expect(s.store.acuerdos.get(s.acuerdo)).toEqual(antes);
  });

  it("rejects an amount above the Politica limit", async () => {
    const s = await escenarioAcuerdo();
    s.store.acuerdos.get(s.acuerdo)!.monto = 501n * USDC;

    const codigo = await rechazo(
      programaComo(W.agente, s).ejecutarRuta({ acuerdo: s.acuerdo, rutaId: RUTA, destino: W.lucia }),
    );

    expect(codigo).toBe(SOLVEX_ERROR__AMOUNT_EXCEEDS_LIMIT);
  });

  it("rejects any signer other than the Politica agent", async () => {
    const s = await escenarioAcuerdo();

    const codigo = await rechazo(
      programaComo(W.atacante, s).ejecutarRuta({ acuerdo: s.acuerdo, rutaId: RUTA, destino: W.lucia }),
    );

    expect(codigo).toBe(SOLVEX_ERROR__UNAUTHORIZED);
  });

  it("rejects routing an agreement the payee has not accepted", async () => {
    const s = await escenarioAcuerdo();
    s.store.acuerdos.get(s.acuerdo)!.estado = EstadoAcuerdo.Creado;

    const codigo = await rechazo(
      programaComo(W.agente, s).ejecutarRuta({ acuerdo: s.acuerdo, rutaId: RUTA, destino: W.lucia }),
    );

    expect(codigo).toBe(SOLVEX_ERROR__AGREEMENT_NOT_ACCEPTED);
  });

  it("keeps every other instruction as the plain mock", async () => {
    const s = await escenarioAcuerdo();
    const simulado = programaComo(W.lucia, s);
    const mock = createMockSolvexClient({ signer: W.lucia, store: s.store });
    expect(Object.keys(simulado).sort()).toEqual(Object.keys(mock).sort());
  });
});
