"use client";

import { AnimatePresence, motion } from "motion/react";
import { ellipsify } from "../../lib/explorer";
import type { ClusterMoniker } from "../../lib/solana-client";
import { TID } from "../../lib/testids";
import { describeTxError, getTxLink } from "../../lib/tx";

type Props = {
  /** Program instruction name, e.g. "aportar". Exposed as `data-action`. */
  action: string;
  signature?: string | null;
  error?: unknown;
  cluster?: ClusterMoniker;
};

export function TxSignature({
  action,
  signature,
  error,
  cluster = "devnet",
}: Props) {
  const key = error ? `error-${action}` : signature ? `sig-${signature}` : null;
  return (
    <AnimatePresence initial={false} mode="popLayout">
      {key ? (
        <motion.div
          key={key}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
        >
          {error ? (
            <TxError action={action} error={error} />
          ) : (
            <TxOk action={action} signature={signature!} cluster={cluster} />
          )}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function TxOk({
  action,
  signature,
  cluster,
}: {
  action: string;
  signature: string;
  cluster: ClusterMoniker;
}) {
  const link = getTxLink(signature, cluster);
  return (
    <div
      data-testid={TID.txSignature}
      data-action={action}
      data-signature={signature}
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-background px-3 py-2 text-xs"
    >
      <span className="font-medium text-foreground/60">{action}</span>
      <code className="font-mono text-foreground">
        {ellipsify(signature, 6)}
      </code>
      {link.href ? (
        <a
          data-testid={TID.txExplorerLink}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-sun-text underline underline-offset-2"
        >
          View on explorer
        </a>
      ) : (
        <span className="rounded bg-accent px-1.5 py-0.5 text-foreground/60">
          Simulated (mock adapter)
        </span>
      )}
    </div>
  );
}

function TxError({ action, error }: { action: string; error: unknown }) {
  const info = describeTxError(error);
  return (
    <div
      data-testid={TID.txError}
      data-action={action}
      data-error-code={info.code ?? undefined}
      role="alert"
      className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
    >
      <span className="font-medium">{action} failed</span>
      {info.name ? <code className="ml-2 font-mono">{info.name}</code> : null}
      <p className="mt-0.5">{info.message}</p>
    </div>
  );
}
