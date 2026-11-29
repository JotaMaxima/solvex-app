import type { DestinoReparto } from "../../generated/solvex";
import { BPS_TOTAL, MAX_DESTINOS_REPARTO } from "../solvex/constants";

export type SplitValidation = { ok: true } | { ok: false; error: string };

/** Mirrors the `ReglaReparto` checks so the form can explain errors before signing. */
export function validateSplitRule(destinos: DestinoReparto[]): SplitValidation {
  if (destinos.length === 0)
    return { ok: false, error: "Add at least one destination." };
  if (destinos.length > MAX_DESTINOS_REPARTO) {
    return {
      ok: false,
      error: `At most ${MAX_DESTINOS_REPARTO} destinations.`,
    };
  }
  if (destinos.some((d) => d.bps <= 0)) {
    return { ok: false, error: "Every destination needs a share above 0%." };
  }
  if (new Set(destinos.map((d) => d.destino)).size !== destinos.length) {
    return { ok: false, error: "Each destination can appear only once." };
  }
  const total = destinos.reduce((sum, d) => sum + d.bps, 0);
  if (total !== BPS_TOTAL) {
    return {
      ok: false,
      error: `Percentages must add up to 100% (now ${total / 100}%).`,
    };
  }
  return { ok: true };
}

export type SplitPart = DestinoReparto & { amount: bigint };

/**
 * Preview of `repartir_cobro`: each share is floored and the rounding remainder
 * goes to the last destination, so the parts always add up to `amount`.
 * Assumption until owner A implements the instruction: same rounding on-chain.
 */
export function previewSplit(
  amount: bigint,
  destinos: DestinoReparto[]
): SplitPart[] {
  const parts = destinos.map((d) => ({
    ...d,
    amount: (amount * BigInt(d.bps)) / BigInt(BPS_TOTAL),
  }));
  const assigned = parts.reduce((sum, p) => sum + p.amount, 0n);
  if (parts.length) parts[parts.length - 1].amount += amount - assigned;
  return parts;
}
