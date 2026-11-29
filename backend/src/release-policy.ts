import type { Address } from "@solana/kit";
import { EstadoBoveda, SEGUNDOS_POR_DIA, TipoBoveda, type Boveda } from "./solvex";

/** Days before `vencimiento` when the off-chain reminder goes out (DOC03 §2.1). */
export const ALERTA_DIAS_ANTES = 5n;

const pozoCompleto = (b: Boveda) => b.montoMeta > 0n && b.totalAportado >= b.montoMeta;

/**
 * Whether the cron should call `liberar` (vencida y completa).
 *
 * This only decides whether trying is worth a transaction. The program is the
 * source of truth: it re-checks the rule and rejects a second call.
 */
export function debeLiberar(b: Boveda, ahora: bigint): boolean {
  return b.estado === EstadoBoveda.Activa && ahora >= b.vencimiento && pozoCompleto(b);
}

export type DecisionAlerta =
  | { enviar: false }
  | {
      enviar: true;
      /** Members who already paid their full quota. */
      destinatarios: Address[];
      /** USDC base units still missing to complete the pool. */
      faltante: bigint;
      vencimiento: bigint;
    };

/**
 * Whether to send the "5 days before" reminder of a SolarSplit group: an
 * off-chain notification to the members who already paid, asking whether they
 * want to add extra money to complete the payment. It never moves funds.
 */
export function decidirAlerta(b: Boveda, ahora: bigint): DecisionAlerta {
  const desde = b.vencimiento - ALERTA_DIAS_ANTES * BigInt(SEGUNDOS_POR_DIA);
  const enVentana = ahora >= desde && ahora < b.vencimiento;
  if (b.tipo !== TipoBoveda.SolarSplit || b.estado !== EstadoBoveda.Activa) return { enviar: false };
  if (!enVentana || pozoCompleto(b)) return { enviar: false };

  const destinatarios = b.miembros
    .filter((m) => m.cuota > 0n && m.aportado >= m.cuota)
    .map((m) => m.wallet);
  if (destinatarios.length === 0) return { enviar: false };

  return {
    enviar: true,
    destinatarios,
    faltante: b.montoMeta - b.totalAportado,
    vencimiento: b.vencimiento,
  };
}
