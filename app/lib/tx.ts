import {
  SOLVEX_ERROR__AMOUNT_EXCEEDS_LIMIT,
  SOLVEX_ERROR__DESTINATION_NOT_ALLOWED,
  SOLVEX_ERROR__GRACE_PERIOD_NOT_OVER,
  SOLVEX_ERROR__NOT_A_MEMBER,
  SOLVEX_ERROR__NOT_IMPLEMENTED,
  SOLVEX_ERROR__RELEASE_CONDITIONS_NOT_MET,
  SOLVEX_ERROR__UNAUTHORIZED,
  SOLVEX_ERROR__VAULT_NOT_ACTIVE,
} from "../generated/solvex";
import { getExplorerUrl } from "./explorer";
import type { ClusterMoniker } from "./solana-client";

/** Anchor `ConstraintHasOne`: a `has_one` account (agent, payee, owner) did not match. */
export const ANCHOR_CONSTRAINT_HAS_ONE = 2001;

export type TxLink = {
  signature: string;
  simulated: boolean;
  href: string | null;
};

const MOCK_PREFIX = "mock-tx-";

export function getTxLink(signature: string, cluster: ClusterMoniker): TxLink {
  const simulated = signature.startsWith(MOCK_PREFIX);
  return {
    signature,
    simulated,
    href: simulated ? null : getExplorerUrl(`/tx/${signature}`, cluster),
  };
}

// Readable names for the codes the demo can hit. Codama's own messages are
// stripped from production bundles, so the UI keeps its own copy.
const KNOWN_ERRORS: Record<number, { name: string; message: string }> = {
  [ANCHOR_CONSTRAINT_HAS_ONE]: {
    name: "ConstraintHasOne",
    message:
      "This wallet does not have the role this action needs (for example, only the payee can confirm).",
  },
  [SOLVEX_ERROR__NOT_IMPLEMENTED]: {
    name: "NotImplemented",
    message: "This instruction is not live on devnet yet.",
  },
  [SOLVEX_ERROR__UNAUTHORIZED]: {
    name: "Unauthorized",
    message: "This wallet is not allowed to do that.",
  },
  [SOLVEX_ERROR__NOT_A_MEMBER]: {
    name: "NotAMember",
    message: "This wallet is not a member of the group.",
  },
  [SOLVEX_ERROR__VAULT_NOT_ACTIVE]: {
    name: "VaultNotActive",
    message: "The vault is not active.",
  },
  [SOLVEX_ERROR__RELEASE_CONDITIONS_NOT_MET]: {
    name: "ReleaseConditionsNotMet",
    message: "The release conditions are not met yet.",
  },
  [SOLVEX_ERROR__GRACE_PERIOD_NOT_OVER]: {
    name: "GracePeriodNotOver",
    message: "The grace period is not over yet.",
  },
  [SOLVEX_ERROR__DESTINATION_NOT_ALLOWED]: {
    name: "DestinationNotAllowed",
    message: "Destination is not in the policy allow-list.",
  },
  [SOLVEX_ERROR__AMOUNT_EXCEEDS_LIMIT]: {
    name: "AmountExceedsLimit",
    message: "Amount is above the agent's limit.",
  },
};

/** Thrown by app-side guards that mirror a program rule in mock mode. */
export class ProgramRuleError extends Error {
  readonly code: number;
  constructor(code: number) {
    super(KNOWN_ERRORS[code]?.message ?? `Program error ${code}`);
    this.name = "ProgramRuleError";
    this.code = code;
  }
}

export type TxErrorInfo = {
  code: number | null;
  name: string | null;
  message: string;
};

function readCode(err: unknown): number | null {
  if (err instanceof ProgramRuleError) return err.code;
  const code = (err as { context?: { code?: unknown } } | null)?.context?.code;
  return typeof code === "number" ? code : null;
}

export function describeTxError(err: unknown): TxErrorInfo {
  const code = readCode(err);
  const known = code === null ? undefined : KNOWN_ERRORS[code];
  if (known) return { code, ...known };
  return {
    code,
    name: null,
    message: err instanceof Error ? err.message : String(err),
  };
}
