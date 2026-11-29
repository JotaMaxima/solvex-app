"use client";

import { useState, type FormEvent } from "react";
import { parseUsdc } from "../../lib/domain/money";
import { MAX_NOMBRE_LEN } from "../../lib/solvex/constants";
import { TID } from "../../lib/testids";
import { Button, Field } from "../ui/primitives";

export type GoalInput = {
  nombre: string;
  montoMeta: bigint;
  vencimiento: bigint;
};

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function GoalForm({
  onSubmit,
  disabled = false,
}: {
  onSubmit: (goal: GoalInput) => void;
  disabled?: boolean;
}) {
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [date, setDate] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    const nombre = name.trim();
    if (!nombre) next.name = "Name is required.";
    else if (new TextEncoder().encode(nombre).length > MAX_NOMBRE_LEN)
      next.name = "Name is too long.";

    let montoMeta = 0n;
    try {
      montoMeta = parseUsdc(target);
      if (montoMeta === 0n) next.target = "Target must be above 0.";
    } catch {
      next.target = "Enter an amount in USDC.";
    }

    const match = DATE.exec(date);
    if (!match) next.date = "Pick a date.";

    if (Object.keys(next).length) return setErrors(next);
    setErrors({});
    const [, y, m, d] = match!;
    onSubmit({
      nombre,
      montoMeta,
      vencimiento: BigInt(Date.UTC(+y, +m - 1, +d) / 1000),
    });
  };

  return (
    <form
      data-testid={TID.goalForm}
      onSubmit={submit}
      noValidate
      className="grid gap-4 md:grid-cols-3"
    >
      <Field
        id="goal-name"
        label="Goal"
        placeholder="Notebook"
        data-testid={TID.goalName}
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={errors.name}
      />
      <Field
        id="goal-target"
        label="Target (USDC)"
        inputMode="decimal"
        placeholder="900"
        data-testid={TID.goalTarget}
        value={target}
        onChange={(e) => setTarget(e.target.value)}
        error={errors.target}
      />
      <Field
        id="goal-date"
        label="Date"
        type="date"
        data-testid={TID.goalDueDate}
        value={date}
        onChange={(e) => setDate(e.target.value)}
        error={errors.date}
      />
      <Button
        type="submit"
        data-testid={TID.goalSubmit}
        disabled={disabled}
        className="self-start md:col-span-3"
      >
        Create goal
      </Button>
    </form>
  );
}
