import type { CatalogoRutas, RielId, Ruta } from "./catalog";
import type { Corredor, MapaDemanda } from "./demand-map";

export const MAX_OPCIONES = 3;
const BPS_TOTAL = 10_000n;

export type Extremo = { moneda: string; riel?: RielId };

export type Solicitud = {
  origen: Extremo;
  destino: Extremo;
  /** Amount in base units of the origin currency (6 decimals). */
  monto: bigint;
};

export type Cotizacion = {
  ruta: Ruta;
  /** Fee in base units of the origin currency, rounded up. */
  costo: bigint;
  /** Amount that arrives, in base units of `monedaLlega`. */
  llega: bigint;
  monedaLlega: string;
  tiempoEstimadoMin: number;
};

export type Alternativa = { tipo: "usdc_wallet"; opciones: Cotizacion[] } | { tipo: "dolares" } | { tipo: "p2p_escrow" };

export type ResultadoCotizacion =
  | { tipo: "rutas"; opciones: Cotizacion[] }
  | { tipo: "sin_ruta"; corredor: Corredor; alternativas: Alternativa[] };

const coincide = (extremo: Extremo, ruta: Ruta["origen"]) =>
  extremo.moneda === ruta.moneda && (extremo.riel === undefined || extremo.riel === ruta.riel);

const etiqueta = (e: Extremo) => (e.riel ? `${e.moneda}/${e.riel}` : e.moneda);

function tasa(catalogo: CatalogoRutas, moneda: string): bigint {
  const valor = catalogo.tasasUsd[moneda];
  if (!valor) throw new Error(`No simulated FX rate for ${moneda}`);
  return BigInt(valor);
}

function cotizarRuta(catalogo: CatalogoRutas, ruta: Ruta, monto: bigint): Cotizacion {
  const costo = (monto * BigInt(ruta.comisionBps) + BPS_TOTAL - 1n) / BPS_TOTAL;
  const llega = ((monto - costo) * tasa(catalogo, ruta.origen.moneda)) / tasa(catalogo, ruta.destino.moneda);
  return { ruta, costo, llega, monedaLlega: ruta.destino.moneda, tiempoEstimadoMin: ruta.tiempoEstimadoMin };
}

/** Matching routes, cheapest first (then fastest), capped at `MAX_OPCIONES`. */
function opciones(catalogo: CatalogoRutas, { origen, destino, monto }: Solicitud): Cotizacion[] {
  return catalogo.rutas
    .filter((r) => coincide(origen, r.origen) && coincide(destino, r.destino))
    .map((r) => cotizarRuta(catalogo, r, monto))
    .sort((a, b) => Number(a.costo - b.costo) || a.tiempoEstimadoMin - b.tiempoEstimadoMin || a.ruta.id.localeCompare(b.ruta.id))
    .slice(0, MAX_OPCIONES);
}

/**
 * Builds the 2 or 3 routes both parties see (cost, amount that arrives, time).
 * Routes are ranked only by what is best for the user. When no route exists,
 * the corridor goes to the demand map and the alternatives are offered.
 */
export async function cotizar(
  catalogo: CatalogoRutas,
  solicitud: Solicitud,
  mapa: MapaDemanda,
): Promise<ResultadoCotizacion> {
  const encontradas = opciones(catalogo, solicitud);
  if (encontradas.length > 0) return { tipo: "rutas", opciones: encontradas };

  const corredor = { origen: etiqueta(solicitud.origen), destino: etiqueta(solicitud.destino) };
  await mapa.registrar(corredor);
  return {
    tipo: "sin_ruta",
    corredor,
    alternativas: [
      { tipo: "usdc_wallet", opciones: opciones(catalogo, { ...solicitud, destino: { moneda: "USDC", riel: "solana" } }) },
      { tipo: "dolares" },
      { tipo: "p2p_escrow" },
    ],
  };
}
