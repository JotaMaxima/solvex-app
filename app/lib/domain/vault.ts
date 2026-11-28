import {
  EstadoBoveda,
  TipoBoveda,
  type Boveda,
  type Miembro,
} from "../../generated/solvex";
import { BPS_TOTAL, SEGUNDOS_POR_DIA } from "../solvex/constants";

// Read-only projections of on-chain state for the UI. The program is the source
// of truth; these mirror the rules in DOC03 §2.1–2.2 so screens can explain
// what each member owes and which action is available right now.

export type MemberStatus = {
  /** Quota for this period: `cuota + deuda - saldo_favor`, never below zero. */
  due: bigint;
  /** What is still missing to cover `due`. */
  pending: bigint;
  /** What was paid over `due` (returned or kept as credit after `liberar`). */
  surplus: bigint;
  paid: boolean;
  surplusReturned: boolean;
};

export function getMemberStatus(m: Miembro): MemberStatus {
  const gross = m.cuota + m.deuda;
  const due = gross > m.saldoFavor ? gross - m.saldoFavor : 0n;
  const pending = due > m.aportado ? due - m.aportado : 0n;
  const surplus = m.aportado > due ? m.aportado - due : 0n;
  return {
    due,
    pending,
    surplus,
    paid: pending === 0n,
    surplusReturned: m.reintegrado,
  };
}

export type VaultProgress = {
  collected: bigint;
  missing: bigint;
  /** 0..10_000, capped. */
  progressBps: number;
  complete: boolean;
};

export function getVaultProgress(
  b: Pick<Boveda, "totalAportado" | "montoMeta">
): VaultProgress {
  const { totalAportado: collected, montoMeta: target } = b;
  const complete = collected >= target;
  const progressBps = complete
    ? BPS_TOTAL
    : Number((collected * BigInt(BPS_TOTAL)) / target);
  return {
    collected,
    missing: complete ? 0n : target - collected,
    progressBps,
    complete,
  };
}

export type VaultPhase =
  | "collecting"
  | "releasable"
  | "grace"
  | "cancellable"
  | "released"
  | "cancelled";

export type VaultPhaseInfo = {
  phase: VaultPhase;
  canRelease: boolean;
  canCancel: boolean;
};

/** `now` is a unix timestamp in seconds (use the cluster clock when available). */
export function getVaultPhase(b: Boveda, now: bigint): VaultPhaseInfo {
  const result = (phase: VaultPhase): VaultPhaseInfo => ({
    phase,
    canRelease: phase === "releasable",
    canCancel: phase === "cancellable",
  });

  if (b.estado === EstadoBoveda.Liberada) return result("released");
  if (b.estado === EstadoBoveda.Cancelada) return result("cancelled");

  const { complete } = getVaultProgress(b);
  const due = now >= b.vencimiento;

  if (b.tipo !== TipoBoveda.SolarSplit) {
    // SolarVault goal: released at the date or once the target is reached.
    return result(due || complete ? "releasable" : "collecting");
  }

  if (!due) return result("collecting");
  if (complete) return result("releasable");
  const graceEnd =
    b.vencimiento + BigInt(b.diasGracia) * BigInt(SEGUNDOS_POR_DIA);
  return result(now > graceEnd ? "cancellable" : "grace");
}
