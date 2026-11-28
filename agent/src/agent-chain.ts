import type { SolvexClient } from "./solvex";

/**
 * Everything the agent can do on-chain: read an agreement and call
 * `ejecutar_ruta`, which only records the route in the `Acuerdo`. It never
 * gets `confirmar_entrega` (signed only by the payee) nor any instruction that
 * moves funds, and the wrapped client is not reachable from this object.
 */
export type AgentChain = Readonly<Pick<SolvexClient, "signerAddress" | "getAcuerdo" | "ejecutarRuta">>;

export function restringirAlAgente(client: SolvexClient): AgentChain {
  return Object.freeze({
    signerAddress: client.signerAddress,
    getAcuerdo: (acuerdo: Parameters<SolvexClient["getAcuerdo"]>[0]) => client.getAcuerdo(acuerdo),
    ejecutarRuta: (params: Parameters<SolvexClient["ejecutarRuta"]>[0]) => client.ejecutarRuta(params),
  });
}
