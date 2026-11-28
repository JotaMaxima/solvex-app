"use client";

import type { Address } from "@solana/kit";
import { AnimatePresence, motion } from "motion/react";
import {
  EstadoBoveda,
  ModoExcedente,
  type Boveda,
} from "../../generated/solvex";
import { ellipsify } from "../../lib/explorer";
import { formatUsdc } from "../../lib/domain/money";
import {
  getMemberStatus,
  getVaultPhase,
  getVaultProgress,
  type VaultPhase,
} from "../../lib/domain/vault";
import { personaName } from "../../lib/solvex/personas";
import { TID } from "../../lib/testids";
import { Amount, Button } from "../ui/primitives";

const PHASE_LABEL: Record<VaultPhase, string> = {
  collecting: "Collecting",
  releasable: "Ready to release",
  grace: "In grace period",
  cancellable: "Can be cancelled",
  released: "Released",
  cancelled: "Cancelled",
};

const PHASE_TONE: Record<VaultPhase, string> = {
  collecting: "bg-accent text-foreground/70",
  releasable: "bg-sun/20 text-sun-text",
  grace: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  cancellable: "bg-destructive/10 text-destructive",
  released: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  cancelled: "bg-accent text-foreground/60",
};

type Props = {
  boveda: Boveda;
  /** Unix seconds. */
  now: bigint;
  onRelease: () => void;
  onRefundSurplus: (wallet: Address) => void;
  busy?: boolean;
};

export function PoolStatus({
  boveda,
  now,
  onRelease,
  onRefundSurplus,
  busy = false,
}: Props) {
  const progress = getVaultProgress(boveda);
  const { phase, canRelease } = getVaultPhase(boveda, now);
  const released = boveda.estado === EstadoBoveda.Liberada;
  const refunds = released && boveda.modoExcedente === ModoExcedente.Reintegrar;

  return (
    <div
      data-testid={TID.poolStatus}
      data-phase={phase}
      className="flex flex-col gap-5"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-foreground/50">Collected</p>
          <p className="text-3xl font-semibold tracking-tight">
            <Amount>
              <span data-testid={TID.poolCollected}>
                {formatUsdc(progress.collected)}
              </span>
            </Amount>
            <span className="text-base font-normal text-foreground/50">
              {" "}
              /{" "}
              <Amount>
                <span data-testid={TID.poolTarget}>
                  {formatUsdc(boveda.montoMeta)}
                </span>
              </Amount>{" "}
              USDC
            </span>
          </p>
        </div>
        <AnimatePresence initial={false} mode="wait">
          <motion.span
            key={phase}
            data-testid={TID.poolPhase}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className={`rounded-full px-3 py-1 text-xs font-medium ${PHASE_TONE[phase]}`}
          >
            {PHASE_LABEL[phase]}
          </motion.span>
        </AnimatePresence>
      </div>

      <div
        role="progressbar"
        aria-label="Pool progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.progressBps / 100}
        className="h-2 overflow-hidden rounded-full bg-accent"
      >
        <motion.div
          className="h-full origin-left rounded-full bg-sun"
          initial={false}
          animate={{ scaleX: progress.progressBps / 10_000 }}
          transition={{ type: "spring", bounce: 0, visualDuration: 0.4 }}
        />
      </div>

      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
        {boveda.miembros.map((m) => {
          const s = getMemberStatus(m);
          const name = personaName(m.wallet) ?? ellipsify(m.wallet);
          return (
            <motion.li
              layout
              key={m.wallet}
              data-testid={TID.memberRow(m.wallet)}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{name}</p>
                <p className="text-xs text-foreground/50">
                  Quota <Amount>{formatUsdc(s.due)}</Amount>
                  {m.deuda > 0n ? (
                    <>
                      {" "}
                      · includes debt <Amount>{formatUsdc(m.deuda)}</Amount>
                    </>
                  ) : null}
                  {m.saldoFavor > 0n ? (
                    <>
                      {" "}
                      · credit <Amount>{formatUsdc(m.saldoFavor)}</Amount>
                    </>
                  ) : null}
                </p>
              </div>
              <div className="flex items-center gap-4 text-right text-xs">
                <div>
                  <p className="text-foreground/50">Pending</p>
                  <Amount
                    className={
                      s.pending > 0n ? "text-foreground" : "text-foreground/40"
                    }
                  >
                    <span data-testid={TID.memberPending(m.wallet)}>
                      {formatUsdc(s.pending)}
                    </span>
                  </Amount>
                </div>
                <div>
                  <p className="text-foreground/50">Surplus</p>
                  <Amount
                    className={
                      s.surplus > 0n ? "text-sun-text" : "text-foreground/40"
                    }
                  >
                    <span data-testid={TID.memberSurplus(m.wallet)}>
                      {formatUsdc(s.surplus)}
                    </span>
                  </Amount>
                </div>
                {refunds && s.surplus > 0n && !s.surplusReturned ? (
                  <Button
                    variant="secondary"
                    className="h-8 px-3 text-xs"
                    data-testid={TID.refundSurplusButton(m.wallet)}
                    disabled={busy}
                    onClick={() => onRefundSurplus(m.wallet)}
                  >
                    Refund surplus
                  </Button>
                ) : null}
              </div>
            </motion.li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          data-testid={TID.releaseButton}
          disabled={!canRelease || busy}
          onClick={onRelease}
        >
          Release to recipient
        </Button>
        <p className="text-xs text-foreground/50">
          Backup button. The backend cron calls{" "}
          <code className="font-mono">liberar</code> at the due date; anyone can
          trigger it, and the program only accepts it when the rule is met.
        </p>
      </div>
    </div>
  );
}
