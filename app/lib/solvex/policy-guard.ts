import {
  SOLVEX_ERROR__AMOUNT_EXCEEDS_LIMIT,
  SOLVEX_ERROR__DESTINATION_NOT_ALLOWED,
  SOLVEX_ERROR__UNAUTHORIZED,
} from "../../generated/solvex";
import { previewSplit } from "../domain/split";
import { ProgramRuleError } from "../tx";
import type { MockSolvexStore } from "./mock-client";
import type { SolvexClient } from "./types";

/**
 * The shared mock does not enforce program rules. The demo needs two of them,
 * so mock mode wraps the client:
 * - `ejecutar_ruta` checks (the agent tries to "send everything to another wallet").
 * - `confirmar_entrega` only by the payee, splitting the payment by their rule.
 * On devnet the program does this itself; this wrapper is not used there.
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
    async confirmarEntrega(params) {
      const acuerdo = store.acuerdos.get(params.acuerdo);
      if (acuerdo && client.signerAddress !== acuerdo.cobrador) {
        throw new ProgramRuleError(SOLVEX_ERROR__UNAUTHORIZED);
      }
      const result = await client.confirmarEntrega(params);
      const regla = acuerdo ? await client.getRegla(acuerdo.cobrador) : null;
      if (acuerdo && regla) {
        // Same transaction on-chain: the payment is split by the payee's rule.
        for (const part of previewSplit(acuerdo.monto, regla.data.destinos)) {
          const vault = store.bovedas.get(part.destino);
          if (!vault) continue;
          vault.totalAportado += part.amount;
          const member = vault.miembros.find(
            (m) => m.wallet === acuerdo.cobrador
          );
          if (member) member.aportado += part.amount;
        }
      }
      return result;
    },
  };
}
