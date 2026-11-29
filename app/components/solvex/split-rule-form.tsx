"use client";

import type { Address } from "@solana/kit";
import { useState, type FormEvent } from "react";
import type { DestinoReparto } from "../../generated/solvex";
import { validateSplitRule } from "../../lib/domain/split";
import { TID } from "../../lib/testids";
import { Button, Field } from "../ui/primitives";

const PERCENT = /^\d{1,3}(\.\d{1,2})?$/;

/** "40" -> 4000 bps, "12.5" -> 1250 bps. Returns null for invalid input. */
function percentToBps(value: string): number | null {
  const v = value.trim();
  if (!v) return 0;
  if (!PERCENT.test(v)) return null;
  const [int, frac = ""] = v.split(".");
  return Number(int) * 100 + Number(frac.padEnd(2, "0"));
}

type Props = {
  destinations: { label: string; address: Address }[];
  initial?: string[];
  onSubmit: (destinos: DestinoReparto[]) => void;
  disabled?: boolean;
};

export function SplitRuleForm({
  destinations,
  initial,
  onSubmit,
  disabled = false,
}: Props) {
  const [shares, setShares] = useState<string[]>(
    initial ?? destinations.map(() => "")
  );
  const [error, setError] = useState<string>();

  const bps = shares.map(percentToBps);
  const total = bps.reduce<number>((sum, b) => sum + (b ?? 0), 0);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (bps.some((b) => b === null))
      return setError("Use percentages like 40 or 12.5.");
    const destinos = destinations
      .map((d, i) => ({ destino: d.address, bps: bps[i] ?? 0 }))
      .filter((d) => d.bps > 0);
    const check = validateSplitRule(destinos);
    if (!check.ok) return setError(check.error);
    setError(undefined);
    onSubmit(destinos);
  };

  return (
    <form
      data-testid={TID.splitRuleForm}
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {destinations.map((d, i) => (
          <Field
            key={d.address}
            id={`split-share-${i}`}
            label={`${d.label} (%)`}
            inputMode="decimal"
            placeholder="0"
            data-testid={TID.splitRuleShare(i)}
            value={shares[i]}
            onChange={(e) =>
              setShares((s) => s.map((v, j) => (j === i ? e.target.value : v)))
            }
          />
        ))}
      </div>
      <p className="text-sm">
        Total{" "}
        <span
          data-testid={TID.splitRuleTotal}
          className={`font-mono tabular-nums ${total === 10_000 ? "text-sun-text" : "text-foreground/70"}`}
        >
          {total / 100}%
        </span>
      </p>
      {error ? (
        <p
          data-testid={TID.splitRuleError}
          role="alert"
          className="text-xs text-destructive"
        >
          {error}
        </p>
      ) : null}
      <Button
        type="submit"
        data-testid={TID.splitRuleSubmit}
        disabled={disabled}
        className="self-start"
      >
        Save split rule
      </Button>
    </form>
  );
}
