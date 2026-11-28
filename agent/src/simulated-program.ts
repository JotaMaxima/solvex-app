import { isSolanaError, SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM, some, type Address } from "@solana/kit";
import {
  createMockSolvexClient,
  EstadoAcuerdo,
  getSolvexErrorMessage,
  MAX_RUTA_ID_LEN,
  SOLVEX_ERROR__AGREEMENT_NOT_ACCEPTED,
  SOLVEX_ERROR__AMOUNT_EXCEEDS_LIMIT,
  SOLVEX_ERROR__DEADLINE_EXPIRED,
  SOLVEX_ERROR__DESTINATION_NOT_ALLOWED,
  SOLVEX_ERROR__POLICY_MISMATCH,
  SOLVEX_ERROR__ROUTE_ID_TOO_LONG,
  SOLVEX_ERROR__UNAUTHORIZED,
  type MockSolvexStore,
  type SolvexClient,
  type SolvexError,
} from "./solvex";

/** Program rejection with the same custom code the real program returns. */
export class SimulatedProgramError extends Error {
  constructor(readonly code: SolvexError) {
    super(`Program rejected the transaction (${code}): ${getSolvexErrorMessage(code)}`);
    this.name = "SimulatedProgramError";
  }
}

/**
 * Custom program error code of a rejected transaction, from the simulated
 * program or from a real `@solana/kit` send (walks the `cause` chain).
 */
export function codigoDeError(error: unknown): number | null {
  for (let e: unknown = error; e; e = (e as { cause?: unknown }).cause) {
    if (e instanceof SimulatedProgramError) return e.code;
    if (isSolanaError(e, SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM)) return e.context.code;
  }
  return null;
}

/**
 * Mock client whose `ejecutar_ruta` enforces the DOC08 rules of the program
 * (signer is the Politica agent, destination allowed, amount within the
 * limit), so the agent can be tested against the rejection before devnet.
 * Every other instruction behaves like the plain mock. The on-chain program
 * stays the source of truth; this only mirrors it.
 */
export function createSimulatedProgramClient(options: {
  signer: Address;
  store: MockSolvexStore;
  ahora?: () => bigint;
}): SolvexClient {
  const { signer, store } = options;
  const ahora = options.ahora ?? (() => BigInt(Math.floor(Date.now() / 1000)));
  const mock = createMockSolvexClient({ signer, store });
  const exigir = (condicion: boolean, code: SolvexError) => {
    if (!condicion) throw new SimulatedProgramError(code);
  };

  return {
    ...mock,
    async ejecutarRuta({ acuerdo: address, rutaId, destino }) {
      const acuerdo = store.acuerdos.get(address);
      const politica = acuerdo && store.politicas.get(acuerdo.politica);
      exigir(!!acuerdo && !!politica, SOLVEX_ERROR__POLICY_MISMATCH);
      exigir(signer === politica!.agente, SOLVEX_ERROR__UNAUTHORIZED);
      exigir(acuerdo!.estado === EstadoAcuerdo.Aceptado, SOLVEX_ERROR__AGREEMENT_NOT_ACCEPTED);
      exigir(ahora() < acuerdo!.plazo, SOLVEX_ERROR__DEADLINE_EXPIRED);
      exigir(new TextEncoder().encode(rutaId).length <= Number(MAX_RUTA_ID_LEN), SOLVEX_ERROR__ROUTE_ID_TOO_LONG);
      exigir(politica!.destinosPermitidos.includes(destino), SOLVEX_ERROR__DESTINATION_NOT_ALLOWED);
      exigir(acuerdo!.monto <= politica!.montoMaximo, SOLVEX_ERROR__AMOUNT_EXCEEDS_LIMIT);

      acuerdo!.rutaId = rutaId;
      acuerdo!.destino = some(destino);
      acuerdo!.estado = EstadoAcuerdo.RutaRegistrada;
      return { signature: `sim-tx-${++store.txCount}` };
    },
  };
}
