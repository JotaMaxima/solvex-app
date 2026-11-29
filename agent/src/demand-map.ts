/** A corridor the agent could not serve, e.g. `EUR/sepa` -> `MXN/spei`. */
export type Corredor = { origen: string; destino: string };

/**
 * "Mapa de demanda": corridors people asked for without a route. Used later to
 * look for partnerships with fintechs and banks (DOC03 §2.3).
 */
export interface MapaDemanda {
  registrar(corredor: Corredor): Promise<void>;
  listar(): Promise<{ corredor: Corredor; pedidos: number }[]>;
}

export function createMemoryDemandMap(): MapaDemanda {
  const pedidos = new Map<string, { corredor: Corredor; pedidos: number }>();
  return {
    async registrar(corredor) {
      const clave = `${corredor.origen}->${corredor.destino}`;
      const actual = pedidos.get(clave) ?? { corredor, pedidos: 0 };
      pedidos.set(clave, { ...actual, pedidos: actual.pedidos + 1 });
    },
    listar: async () => [...pedidos.values()],
  };
}
