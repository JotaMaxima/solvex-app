import {
  SOLVEX_ERROR__AMOUNT_EXCEEDS_LIMIT,
  SOLVEX_ERROR__DESTINATION_NOT_ALLOWED,
  SOLVEX_ERROR__UNAUTHORIZED,
} from "../../generated/solvex";
import { ProgramRuleError } from "../tx";
import type { MockSolvexStore } from "./mock-client";
import type { SolvexClient } from "./types";

/**
 * The shared mock does not enforce program rules. The demo's security close
 * (the agent tries to "send everything to another wallet") needs the
 * `ejecutar_ruta` checks, so mock mode wraps the client with them.
 * On devnet the program itself rejects; this guard is not used there.
 */
export function withMockPolicyGuard(
  client: SolvexClient,
  store: MockSolvexStore
): SolvexClient {
  return {
    ...client,
    async ejecutarRuta(params) {
      const acuerdo = store.acuerdos.get(params.acuerdo);
      const politica = acuerdo
        ? store.politicas.get(acuerdo.politica)
        : undefined;
      if (acuerdo && politica) {
        if (client.signerAddress !== politica.agente) {
          throw new ProgramRuleError(SOLVEX_ERROR__UNAUTHORIZED);
        }
        if (!politica.destinosPermitidos.includes(params.destino)) {
          throw new ProgramRuleError(SOLVEX_ERROR__DESTINATION_NOT_ALLOWED);
        }
        if (politica.montoMaximo > 0n && acuerdo.monto > politica.montoMaximo) {
          throw new ProgramRuleError(SOLVEX_ERROR__AMOUNT_EXCEEDS_LIMIT);
        }
      }
      return client.ejecutarRuta(params);
    },
  };
}
