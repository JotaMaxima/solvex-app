"use client";

import { useState, type FormEvent } from "react";
import { parseUsdc } from "../../lib/domain/money";
import { TID } from "../../lib/testids";
import { Button, Field } from "../ui/primitives";

export function ContributeForm({
  onSubmit,
  disabled = false,
  hint,
}: {
  onSubmit: (monto: bigint) => void;
  disabled?: boolean;
  hint?: string;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    try {
      const monto = parseUsdc(value);
      if (monto === 0n) throw new Error("zero");
      setError(undefined);
      onSubmit(monto);
      setValue("");
    } catch {
      setError("Enter an amount in USDC above 0 (up to 6 decimals).");
    }
  };

  return (
    <form
      data-testid={TID.contributeForm}
      onSubmit={submit}
      noValidate
      className="flex flex-wrap items-start gap-3"
    >
      <Field
        id="contribute-amount"
        label="Amount (USDC)"
        inputMode="decimal"
        placeholder="100.00"
        autoComplete="off"
        data-testid={TID.contributeAmount}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        error={error}
        hint={hint}
        className="min-w-48 flex-1"
      />
      <Button
        type="submit"
        data-testid={TID.contributeSubmit}
        disabled={disabled}
        className="mt-6"
      >
        Contribute
      </Button>
    </form>
  );
}
