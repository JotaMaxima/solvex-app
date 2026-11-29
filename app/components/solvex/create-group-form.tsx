"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState, type FormEvent } from "react";
import {
  buildCreateGroupParams,
  type CreateGroupInput,
} from "../../lib/domain/create-group";
import { MAX_MIEMBROS } from "../../lib/solvex/constants";
import type { CrearBovedaParams } from "../../lib/solvex/types";
import { TID } from "../../lib/testids";
import { Button, Field } from "../ui/primitives";

const EMPTY: CreateGroupInput = {
  name: "",
  recipient: "",
  dueInMinutes: "2",
  graceDays: "3",
  surplusMode: "refund",
  members: [{ wallet: "", quota: "" }],
};

type Props = {
  onSubmit: (params: CrearBovedaParams) => void;
  /** Unix seconds; injected so the due date is testable. */
  now: () => bigint;
  nextId: () => bigint;
  defaults?: CreateGroupInput;
  disabled?: boolean;
};

export function CreateGroupForm({
  onSubmit,
  now,
  nextId,
  defaults = EMPTY,
  disabled = false,
}: Props) {
  const [form, setForm] = useState<CreateGroupInput>(defaults);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = <K extends keyof CreateGroupInput>(
    key: K,
    value: CreateGroupInput[K]
  ) => setForm((f) => ({ ...f, [key]: value }));
  const setMember = (i: number, key: "wallet" | "quota", value: string) =>
    setForm((f) => ({
      ...f,
      members: f.members.map((m, j) => (j === i ? { ...m, [key]: value } : m)),
    }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const result = buildCreateGroupParams(form, { id: nextId(), now: now() });
    if (!result.ok) return setErrors(result.errors);
    setErrors({});
    onSubmit(result.params);
  };

  return (
    <form
      data-testid={TID.createGroupForm}
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-5"
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Field
          id="group-name"
          label="Group name"
          placeholder="Depto 3B"
          data-testid={TID.createGroupName}
          value={form.name}
          onChange={(e) => set("name", e.target.value)}
          error={errors.name}
        />
        <Field
          id="group-recipient"
          label="Recipient wallet"
          placeholder="Landlord's address"
          data-testid={TID.createGroupRecipient}
          value={form.recipient}
          onChange={(e) => set("recipient", e.target.value)}
          error={errors.recipient}
        />
        <Field
          id="group-due"
          label="Due in (minutes)"
          inputMode="numeric"
          data-testid={TID.createGroupDueMinutes}
          value={form.dueInMinutes}
          onChange={(e) => set("dueInMinutes", e.target.value)}
          error={errors.dueInMinutes}
        />
        <Field
          id="group-grace"
          label="Grace days"
          inputMode="numeric"
          data-testid={TID.createGroupGraceDays}
          value={form.graceDays}
          onChange={(e) => set("graceDays", e.target.value)}
          error={errors.graceDays}
          hint="After these days, any member can cancel an incomplete pool."
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-xs font-medium text-foreground/70">
          If someone pays more than their quota
        </legend>
        <div
          className="flex flex-wrap gap-4 text-sm"
          data-testid={TID.createGroupSurplusMode}
        >
          {(
            [
              ["refund", "Refund it after the payment"],
              ["credit", "Keep it as credit for next period"],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex items-center gap-2">
              <input
                type="radio"
                name="surplus"
                value={value}
                checked={form.surplusMode === value}
                onChange={() => set("surplusMode", value)}
                className="accent-sun"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-xs font-medium text-foreground/70">
          Members and quotas (fixed once created, max {MAX_MIEMBROS})
        </legend>
        <AnimatePresence initial={false}>
          {form.members.map((m, i) => (
            <motion.div
              key={i}
              layout
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="grid gap-3 md:grid-cols-[1fr_10rem]"
            >
              <Field
                id={`member-wallet-${i}`}
                label={`Member ${i + 1} wallet`}
                data-testid={TID.createGroupMemberWallet(i)}
                value={m.wallet}
                onChange={(e) => setMember(i, "wallet", e.target.value)}
                error={errors[`members.${i}.wallet`]}
              />
              <Field
                id={`member-quota-${i}`}
                label="Quota (USDC)"
                inputMode="decimal"
                data-testid={TID.createGroupMemberQuota(i)}
                value={m.quota}
                onChange={(e) => setMember(i, "quota", e.target.value)}
                error={errors[`members.${i}.quota`]}
              />
            </motion.div>
          ))}
        </AnimatePresence>
        {errors.members ? (
          <p role="alert" className="text-xs text-destructive">
            {errors.members}
          </p>
        ) : null}
        <Button
          variant="ghost"
          className="self-start"
          data-testid={TID.createGroupAddMember}
          disabled={form.members.length >= MAX_MIEMBROS}
          onClick={() =>
            set("members", [...form.members, { wallet: "", quota: "" }])
          }
        >
          + Add member
        </Button>
      </fieldset>

      <Button
        type="submit"
        data-testid={TID.createGroupSubmit}
        disabled={disabled}
        className="self-start"
      >
        Create group
      </Button>
    </form>
  );
}
