import type { BovedaSource } from "../ports";
import type { MockSolvexStore } from "../solvex";

/** Reads the vaults of the in-memory mock store (simulated on-chain state). */
export function createStoreBovedaSource(store: MockSolvexStore): BovedaSource {
  return {
    listar: async () => [...store.bovedas].map(([address, data]) => ({ address, data })),
  };
}
