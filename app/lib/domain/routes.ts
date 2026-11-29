// Route catalog shape returned by the SolarExchange agent. Mirrors
// agent/routes/catalog.json (owned by C); keep in sync if C changes it.

export type Riel = {
  id: string;
  nombre: string;
  moneda: string;
  region: string;
  tipo: "banco" | "billetera" | "onchain";
};

export type PasoRuta = {
  tipo: "onramp" | "swap" | "offramp";
  desde: string;
  hacia: string;
  proveedor: string;
};

export type Ruta = {
  id: string;
  origen: { riel: string; moneda: string };
  destino: { riel: string; moneda: string };
  pasos: PasoRuta[];
  comisionBps: number;
  tiempoEstimadoMin: number;
  liquidacionOnchain: boolean;
};

export type RouteCatalog = {
  version: number;
  simulado: boolean;
  nota: string;
  rieles: Riel[];
  rutas: Ruta[];
};

export type RouteQuote = {
  id: string;
  /** Currencies along the way, e.g. ["EUR", "EURC", "USDC"]. */
  path: string[];
  providers: string[];
  originRail: string;
  destinationRail: string;
  /** Same base units as `monto`. */
  fee: bigint;
  received: bigint;
  minutes: number;
  /** True when the route settles in a Solana wallet (full "arrives or refunds" guarantee). */
  onchain: boolean;
  feeBps: number;
};

export const MAX_ROUTES_SHOWN = 3;

/** Both parties see the same 2–3 routes: cost, amount received and time (DOC03 §2.3). */
export function quoteRoutes(
  catalog: RouteCatalog,
  query: { origenRiel: string; destinoRiel?: string; monto: bigint }
): RouteQuote[] {
  const railName = (id: string) =>
    catalog.rieles.find((r) => r.id === id)?.nombre ?? id;
  return catalog.rutas
    .filter((r) => r.origen.riel === query.origenRiel)
    .filter((r) => !query.destinoRiel || r.destino.riel === query.destinoRiel)
    .map((r) => {
      // Fee rounds up: the received amount is never overstated.
      const fee = (query.monto * BigInt(r.comisionBps) + 9_999n) / 10_000n;
      return {
        id: r.id,
        path: [
          r.pasos[0]?.desde ?? r.origen.moneda,
          ...r.pasos.map((p) => p.hacia),
        ],
        providers: r.pasos.map((p) => p.proveedor),
        originRail: railName(r.origen.riel),
        destinationRail: railName(r.destino.riel),
        fee,
        received: query.monto > fee ? query.monto - fee : 0n,
        minutes: r.tiempoEstimadoMin,
        onchain: r.liquidacionOnchain,
        feeBps: r.comisionBps,
      };
    })
    .sort((a, b) => a.feeBps - b.feeBps || a.minutes - b.minutes)
    .slice(0, MAX_ROUTES_SHOWN);
}
