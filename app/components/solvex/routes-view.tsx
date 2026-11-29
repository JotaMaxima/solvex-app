"use client";

import { motion } from "motion/react";
import { formatUsdc } from "../../lib/domain/money";
import type { RouteQuote } from "../../lib/domain/routes";
import { TID } from "../../lib/testids";
import { Amount, Button } from "../ui/primitives";

type Props = {
  quotes: RouteQuote[];
  selectedId?: string | null;
  onSelect: (id: string) => void;
  disabled?: boolean;
};

export function RoutesView({
  quotes,
  selectedId,
  onSelect,
  disabled = false,
}: Props) {
  if (!quotes.length) {
    return (
      <p className="rounded-xl border border-dashed border-border p-4 text-sm text-foreground/60">
        No route for this corridor yet. The agent can offer USDC to a Solana
        wallet instead, and records the request in the demand map.
      </p>
    );
  }

  return (
    <ul className="grid gap-3 md:grid-cols-3">
      {quotes.map((q) => {
        const selected = q.id === selectedId;
        return (
          <motion.li
            layout
            key={q.id}
            data-testid={TID.routeOption(q.id)}
            aria-current={selected ? "true" : undefined}
            className={`flex flex-col gap-3 rounded-xl border p-4 transition-colors ${
              selected ? "border-sun bg-sun/10" : "border-border bg-background"
            }`}
          >
            <p className="text-sm font-medium">{q.path.join(" → ")}</p>
            <p className="text-xs text-foreground/50">
              {q.originRail} → {q.destinationRail}
            </p>
            <dl className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <dt className="text-foreground/50">Cost</dt>
                <dd>
                  <Amount>{formatUsdc(q.fee, { unit: true })}</Amount>
                </dd>
              </div>
              <div>
                <dt className="text-foreground/50">Arrives</dt>
                <dd>
                  <Amount>{formatUsdc(q.received, { unit: true })}</Amount>
                </dd>
              </div>
              <div>
                <dt className="text-foreground/50">Time</dt>
                <dd>
                  <Amount>~{q.minutes} min</Amount>
                </dd>
              </div>
            </dl>
            <p className="text-xs text-foreground/50">
              {q.onchain
                ? "Settles on-chain: arrives or is refunded."
                : "Off-chain step: the local currency payout depends on a licensed provider."}
            </p>
            <Button
              variant={selected ? "primary" : "secondary"}
              data-testid={TID.routeSelect(q.id)}
              disabled={disabled}
              onClick={() => onSelect(q.id)}
              className="mt-auto"
            >
              {selected ? "Chosen route" : "Choose route"}
            </Button>
          </motion.li>
        );
      })}
    </ul>
  );
}
