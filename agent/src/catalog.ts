import catalogJson from "../routes/catalog.json";

export type RielId = "sepa" | "pix" | "spei" | "cvu" | "solana";

export type Riel = {
  id: RielId;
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
  /** Stored on-chain as `Acuerdo.ruta_id` by `ejecutar_ruta` (max 32 bytes). */
  id: string;
  origen: { riel: RielId; moneda: string };
  destino: { riel: RielId; moneda: string };
  pasos: PasoRuta[];
  comisionBps: number;
  tiempoEstimadoMin: number;
  /** True when the route ends on-chain in the payee wallet (MVP guarantee). */
  liquidacionOnchain: boolean;
};

export type CatalogoRutas = {
  version: number;
  simulado: boolean;
  nota: string;
  /** Simulated FX: micro-USD per 1 unit of each currency, as integer strings (never floats for money). */
  tasasUsd: Record<string, string>;
  rieles: Riel[];
  rutas: Ruta[];
};

/** Simulated route catalog (SEPA, Pix, SPEI, CVU). Read-only data, no routing logic. */
export const catalogo = catalogJson as CatalogoRutas;
