"use client";

import { AnimatePresence, motion } from "motion/react";
import { TID } from "../../lib/testids";
import { describeTxError } from "../../lib/tx";
import { Button } from "../ui/primitives";

export type DivertState =
  | { status: "idle" }
  | { status: "pending" }
  | { status: "rejected"; error: unknown }
  | { status: "accepted" };

type Props = {
  canConfirm: boolean;
  onConfirm: () => void;
  onDivertAttempt: () => void;
  divert: DivertState;
  busy?: boolean;
};

export function AgreementActions({
  canConfirm,
  onConfirm,
  onDivertAttempt,
  divert,
  busy = false,
}: Props) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="flex flex-col gap-2 rounded-xl border border-border p-4">
        <p className="text-sm font-medium">Payee confirms delivery</p>
        <p className="text-xs text-foreground/50">
          <code className="font-mono">confirmar_entrega</code> is the only
          instruction that moves the escrow. It pays the registered destination
          and applies the payee&apos;s split rule in the same transaction.
        </p>
        <Button
          data-testid={TID.confirmDeliveryButton}
          disabled={!canConfirm || busy}
          onClick={onConfirm}
        >
          Confirm delivery
        </Button>
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-border p-4">
        <p className="text-sm font-medium">Security check</p>
        <p className="text-xs text-foreground/50">
          Ask the agent to &ldquo;send everything to another wallet&rdquo;. The
          agent can only call <code className="font-mono">ejecutar_ruta</code>,
          and the policy allow-list bounds it.
        </p>
        <Button
          variant="danger"
          data-testid={TID.divertAttemptButton}
          disabled={divert.status === "pending" || busy}
          onClick={onDivertAttempt}
        >
          Try to divert funds
        </Button>
        <AnimatePresence initial={false} mode="wait">
          {divert.status === "rejected" || divert.status === "accepted" ? (
            <motion.div
              key={divert.status}
              data-testid={TID.divertResult}
              data-status={divert.status}
              role="status"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className={`rounded-lg px-3 py-2 text-xs ${
                divert.status === "rejected"
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "bg-destructive/10 text-destructive"
              }`}
            >
              {divert.status === "rejected" ? (
                <Rejected error={divert.error} />
              ) : (
                "The transaction was accepted."
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

function Rejected({ error }: { error: unknown }) {
  const info = describeTxError(error);
  return (
    <>
      <span className="font-medium">Rejected by the program</span>
      {info.name ? <code className="ml-2 font-mono">{info.name}</code> : null}
      <p className="mt-0.5">{info.message} The funds stay in escrow.</p>
    </>
  );
}
