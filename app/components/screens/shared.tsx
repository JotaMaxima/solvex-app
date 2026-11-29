"use client";

import type { Address } from "@solana/kit";
import type { ReactNode } from "react";
import { ellipsify } from "../../lib/explorer";
import { PERSONA_LIST, personaName } from "../../lib/solvex/personas";
import { useSolvex } from "../../lib/solvex/provider";
import type { TxOutcome } from "../../lib/solvex/use-tx";
import { TID } from "../../lib/testids";
import { TxSignature } from "../solvex/tx-signature";

export function TxFor({
  action,
  outcome,
}: {
  action: string;
  outcome?: TxOutcome;
}) {
  if (!outcome) return null;
  return "signature" in outcome ? (
    <TxSignature action={action} signature={outcome.signature} />
  ) : (
    <TxSignature action={action} error={outcome.error} />
  );
}

export function who(address: Address | null | undefined): string {
  if (!address) return "—";
  return personaName(address) ?? ellipsify(address);
}

/** In mock mode, pick which persona signs. In kit mode, the connected wallet signs. */
export function ActingAs({ options }: { options?: Address[] }) {
  const { mode, actor, setActor } = useSolvex();
  if (mode !== "mock") {
    return (
      <p className="text-xs text-foreground/60">Signing with {who(actor)}</p>
    );
  }
  const list = options ?? PERSONA_LIST.map((p) => p.address);
  return (
    <label className="flex items-center gap-2 text-xs text-foreground/70">
      Acting as
      <select
        data-testid={TID.actingAs}
        value={actor ?? ""}
        onChange={(e) => setActor(e.target.value as Address)}
        className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
      >
        {list.map((a) => (
          <option key={a} value={a}>
            {who(a)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ScreenHeader({
  title,
  lead,
  children,
}: {
  title: string;
  lead: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 pb-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">
          {title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-foreground/60">
          {lead}
        </p>
      </div>
      {children}
    </header>
  );
}

export function SignsAs({ address }: { address: Address | null }) {
  return (
    <span className="text-xs text-foreground/50">Signs as {who(address)}</span>
  );
}
