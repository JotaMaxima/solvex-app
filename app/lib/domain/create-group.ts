import { isAddress, type Address } from "@solana/kit";
import { ModoExcedente, TipoBoveda } from "../../generated/solvex";
import type { CrearBovedaParams } from "../solvex/types";
import { MAX_MIEMBROS, MAX_NOMBRE_LEN } from "../solvex/constants";
import { parseUsdc } from "./money";

export type CreateGroupInput = {
  name: string;
  recipient: string;
  dueInMinutes: string;
  graceDays: string;
  surplusMode: "refund" | "credit";
  members: { wallet: string; quota: string }[];
};

export type CreateGroupResult =
  | { ok: true; params: CrearBovedaParams }
  | { ok: false; errors: Record<string, string> };

const WHOLE = /^\d+$/;

/** Turns the SolarSplit form into `crear_boveda` params. The target is the sum of quotas. */
export function buildCreateGroupParams(
  input: CreateGroupInput,
  ctx: { id: bigint; now: bigint }
): CreateGroupResult {
  const errors: Record<string, string> = {};
  const name = input.name.trim();

  if (!name) errors.name = "Name is required.";
  else if (new TextEncoder().encode(name).length > MAX_NOMBRE_LEN) {
    errors.name = `Name must be ${MAX_NOMBRE_LEN} bytes or less.`;
  }

  const recipient = input.recipient.trim();
  if (!isAddress(recipient)) errors.recipient = "Enter a valid Solana address.";

  const minutes = input.dueInMinutes.trim();
  if (!WHOLE.test(minutes) || BigInt(minutes) === 0n) {
    errors.dueInMinutes = "Due date must be in the future.";
  }

  const grace = input.graceDays.trim();
  if (!WHOLE.test(grace) || Number(grace) > 255) {
    errors.graceDays = "Grace days must be a whole number from 0.";
  }

  if (input.members.length === 0) errors.members = "Add at least one member.";
  if (input.members.length > MAX_MIEMBROS) {
    errors.members = `A group has at most ${MAX_MIEMBROS} members.`;
  }

  const seen = new Set<string>();
  const miembros: { wallet: Address; cuota: bigint }[] = [];
  input.members.forEach((m, i) => {
    const wallet = m.wallet.trim();
    if (!isAddress(wallet))
      errors[`members.${i}.wallet`] = "Enter a valid Solana address.";
    else if (seen.has(wallet))
      errors[`members.${i}.wallet`] = "This wallet is already a member.";
    seen.add(wallet);

    let cuota = 0n;
    try {
      cuota = parseUsdc(m.quota);
      if (cuota === 0n) errors[`members.${i}.quota`] = "Quota must be above 0.";
    } catch {
      errors[`members.${i}.quota`] = "Enter an amount in USDC.";
    }
    miembros.push({ wallet: wallet as Address, cuota });
  });

  if (Object.keys(errors).length) return { ok: false, errors };

  return {
    ok: true,
    params: {
      id: ctx.id,
      tipo: TipoBoveda.SolarSplit,
      nombre: name,
      destinatario: recipient as Address,
      montoMeta: miembros.reduce((sum, m) => sum + m.cuota, 0n),
      vencimiento: ctx.now + BigInt(minutes) * 60n,
      diasGracia: Number(grace),
      periodo: 0n,
      modoExcedente:
        input.surplusMode === "credit"
          ? ModoExcedente.SaldoFavor
          : ModoExcedente.Reintegrar,
      miembros,
    },
  };
}
