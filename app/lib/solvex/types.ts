import type { AccountMeta, Address } from "@solana/kit";
import type {
  Acuerdo,
  Boveda,
  DestinoRepartoArgs,
  NuevoMiembroArgs,
  ModoExcedente,
  Politica,
  ReglaReparto,
  TipoBoveda,
} from "../../generated/solvex";

/** An on-chain account decoded with the Codama types. */
export type WithAddress<T> = { address: Address; data: T };

export type TxResult = { signature: string };

export type CrearBovedaParams = {
  id: bigint;
  tipo: TipoBoveda;
  nombre: string;
  destinatario: Address;
  montoMeta: bigint;
  /** Unix timestamp in seconds. */
  vencimiento: bigint;
  diasGracia: number;
  /** Seconds; `0n` = not recurring. */
  periodo: bigint;
  modoExcedente: ModoExcedente;
  miembros: NuevoMiembroArgs[];
  /** Agent allowed to call `ejecutar_ruta`. Omit for vaults without agent. */
  agente?: Address;
  destinosPermitidos?: Address[];
  montoMaximo?: bigint;
};

export type CrearAcuerdoParams = {
  id: bigint;
  cobrador: Address;
  /** Payee SolarExchange `Boveda` whose `Politica` bounds the agent. */
  bovedaCobrador: Address;
  monto: bigint;
  monedaOrigen: string;
  monedaDestino: string;
  /** Unix timestamp in seconds. */
  plazo: bigint;
};

/**
 * Port every UI, backend job and agent tool talks to. One method per program
 * instruction plus reads. Two adapters implement it:
 * - `createMockSolvexClient`: in-memory, no network (for parallel work).
 * - `createKitSolvexClient`: @solana/kit + Codama (real program).
 *
 * The signer is bound when the client is created; methods act on behalf of it.
 */
export interface SolvexClient {
  readonly signerAddress: Address;

  // --- Reads ---------------------------------------------------------------
  getBoveda(address: Address): Promise<WithAddress<Boveda> | null>;
  getAcuerdo(address: Address): Promise<WithAddress<Acuerdo> | null>;
  getRegla(owner: Address): Promise<WithAddress<ReglaReparto> | null>;
  getPolitica(boveda: Address): Promise<WithAddress<Politica> | null>;

  // --- Boveda --------------------------------------------------------------
  crearBoveda(params: CrearBovedaParams): Promise<TxResult & { boveda: Address }>;
  aportar(params: { boveda: Address; monto: bigint }): Promise<TxResult>;
  liberar(params: { boveda: Address }): Promise<TxResult>;
  reintegrarExcedente(params: { boveda: Address; miembro: Address }): Promise<TxResult>;
  cancelar(params: { boveda: Address }): Promise<TxResult>;
  reembolsar(params: { boveda: Address; miembro: Address }): Promise<TxResult>;
  retirar(params: { boveda: Address; monto: bigint }): Promise<TxResult>;
  cerrarBoveda(params: { boveda: Address }): Promise<TxResult>;
  proponerDestinatario(params: { boveda: Address; nuevoDestinatario: Address }): Promise<TxResult>;
  aprobarDestinatario(params: { boveda: Address }): Promise<TxResult>;

  // --- ReglaReparto --------------------------------------------------------
  crearRegla(params: { destinos: DestinoRepartoArgs[] }): Promise<TxResult & { regla: Address }>;
  /** `remainingAccounts` follow the layout documented in `repartir_cobro.rs`. */
  repartirCobro(params: { monto: bigint; remainingAccounts?: AccountMeta[] }): Promise<TxResult>;
  cerrarRegla(): Promise<TxResult>;

  // --- Acuerdo (SolarExchange) ---------------------------------------------
  crearAcuerdo(params: CrearAcuerdoParams): Promise<TxResult & { acuerdo: Address }>;
  aceptarAcuerdo(params: { acuerdo: Address }): Promise<TxResult>;
  ejecutarRuta(params: { acuerdo: Address; rutaId: string; destino: Address }): Promise<TxResult>;
  confirmarEntrega(params: {
    acuerdo: Address;
    remainingAccounts?: AccountMeta[];
  }): Promise<TxResult>;
  reembolsarAcuerdo(params: { acuerdo: Address }): Promise<TxResult>;
}
