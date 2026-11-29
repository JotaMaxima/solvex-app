import { createMockSolvexClient, createMockStore, ModoExcedente, TipoBoveda, type MockSolvexStore } from "./solvex";
import { WALLETS } from "./test-fixtures";

const CUOTA = 100_000_000n;
const DIA = 86_400n;

/**
 * Simulated on-chain state for running the cron without devnet:
 * "Depto 3B" is due and complete (liberar), "Depto 4C" is due in 3 days and
 * incomplete (5-day reminder to Lucía, who already paid).
 */
export async function crearEstadoDemo(ahora: bigint): Promise<MockSolvexStore> {
  const store = createMockStore();
  const as = (signer: (typeof WALLETS)[keyof typeof WALLETS]) => createMockSolvexClient({ signer, store });

  const grupo = (id: bigint, nombre: string, vencimiento: bigint) =>
    as(WALLETS.creador).crearBoveda({
      id,
      tipo: TipoBoveda.SolarSplit,
      nombre,
      destinatario: WALLETS.propietario,
      montoMeta: 3n * CUOTA,
      vencimiento,
      diasGracia: 3,
      periodo: 0n,
      modoExcedente: ModoExcedente.Reintegrar,
      miembros: [WALLETS.lucia, WALLETS.martin, WALLETS.sofia].map((wallet) => ({ wallet, cuota: CUOTA })),
    });

  const { boveda: depto3b } = await grupo(1n, "Depto 3B", ahora - 60n);
  await as(WALLETS.lucia).aportar({ boveda: depto3b, monto: CUOTA });
  await as(WALLETS.martin).aportar({ boveda: depto3b, monto: CUOTA });
  await as(WALLETS.sofia).aportar({ boveda: depto3b, monto: 120_000_000n });

  const { boveda: depto4c } = await grupo(2n, "Depto 4C", ahora + 3n * DIA);
  await as(WALLETS.lucia).aportar({ boveda: depto4c, monto: CUOTA });
  return store;
}
