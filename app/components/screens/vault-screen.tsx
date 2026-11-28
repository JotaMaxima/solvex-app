"use client";

import type { Address } from "@solana/kit";
import { motion } from "motion/react";
import { useCallback } from "react";
import { ModoExcedente, TipoBoveda } from "../../generated/solvex";
import { formatUsdc } from "../../lib/domain/money";
import { getVaultProgress } from "../../lib/domain/vault";
import { useReader, useSolvex } from "../../lib/solvex/provider";
import { useAccount, useTx } from "../../lib/solvex/use-tx";
import { TID } from "../../lib/testids";
import { GoalForm, type GoalInput } from "../solvex/goal-form";
import { SplitRuleForm } from "../solvex/split-rule-form";
import { Amount, Card } from "../ui/primitives";
import { ActingAs, ScreenHeader, TxFor } from "./shared";

export function VaultScreen() {
  const { as, actor, known, remember, version, bump } = useSolvex();
  const reader = useReader();
  const tx = useTx(bump);
  const goals = known.filter((k) => k.kind === "goal");
  const groups = known.filter((k) => k.kind === "group");

  const loadRule = useCallback(
    () => (reader && actor ? reader.getRegla(actor) : Promise.resolve(null)),
    [reader, actor]
  );
  const { data: rule } = useAccount(loadRule, version);
  const shareOf = (address: Address) =>
    rule?.data.destinos.find((d) => d.destino === address)?.bps ?? 0;

  const createGoal = async (goal: GoalInput) => {
    const client = as(actor);
    if (!client || !actor) return;
    const result = await tx.run("crear_boveda", () =>
      client.crearBoveda({
        id: BigInt(Date.now()),
        tipo: TipoBoveda.SolarVault,
        nombre: goal.nombre,
        destinatario: actor,
        montoMeta: goal.montoMeta,
        vencimiento: goal.vencimiento,
        diasGracia: 0,
        periodo: 0n,
        modoExcedente: ModoExcedente.Reintegrar,
        miembros: [{ wallet: actor, cuota: goal.montoMeta }],
      })
    );
    if (result)
      remember({ kind: "goal", address: result.boveda, label: goal.nombre });
  };

  const destinations = [
    ...groups.map((g) => ({ label: `${g.label} pool`, address: g.address })),
    ...goals.map((g) => ({ label: `${g.label} goal`, address: g.address })),
    ...(actor ? [{ label: "My wallet", address: actor }] : []),
  ].slice(0, 6);

  return (
    <>
      <ScreenHeader
        title="SolarVault"
        lead="Savings in digital dollars with rules. Every incoming payment sets aside a share for your goals, in the same transaction, without you doing anything. Withdrawals are instant. No yield is promised."
      >
        <ActingAs />
      </ScreenHeader>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-lg font-semibold">New goal</h2>
          <GoalForm
            onSubmit={createGoal}
            disabled={!actor || tx.pending !== null}
          />
          <div className="mt-4">
            <TxFor action="crear_boveda" outcome={tx.last("crear_boveda")} />
          </div>
          <ul className="mt-6 flex flex-col gap-3">
            {goals.map((g) => (
              <GoalItem
                key={g.address}
                address={g.address}
                shareBps={shareOf(g.address)}
                version={version}
              />
            ))}
          </ul>
        </Card>

        <Card>
          <h2 className="mb-1 text-lg font-semibold">Split rule</h2>
          <p className="mb-4 text-xs text-foreground/50">
            How each incoming payment is divided (up to 4 destinations, 100% in
            total). Applied by{" "}
            <code className="font-mono">confirmar_entrega</code> and{" "}
            <code className="font-mono">repartir_cobro</code>.
          </p>
          {destinations.length ? (
            <SplitRuleForm
              key={destinations.map((d) => d.address).join()}
              destinations={destinations}
              initial={destinations.map((d) => {
                const bps = shareOf(d.address);
                return bps ? String(bps / 100) : "";
              })}
              disabled={!actor || tx.pending !== null}
              onSubmit={(destinos) => {
                const client = as(actor);
                if (client)
                  tx.run("crear_regla", () => client.crearRegla({ destinos }));
              }}
            />
          ) : (
            <p className="text-sm text-foreground/50">
              Create a group or a goal first.
            </p>
          )}
          <div className="mt-4">
            <TxFor action="crear_regla" outcome={tx.last("crear_regla")} />
          </div>
        </Card>
      </div>
    </>
  );
}

function GoalItem({
  address,
  shareBps,
  version,
}: {
  address: Address;
  shareBps: number;
  version: number;
}) {
  const reader = useReader();
  const load = useCallback(
    () => (reader ? reader.getBoveda(address) : Promise.resolve(null)),
    [reader, address]
  );
  const { data } = useAccount(load, version);
  if (!data) return null;
  const goal = data.data;
  const progress = getVaultProgress(goal);
  return (
    <li
      data-testid={TID.goalCard(address)}
      className="rounded-xl border border-border p-4"
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-medium">{goal.nombre}</p>
        <p className="text-xs text-foreground/50">
          {shareBps
            ? `${shareBps / 100}% of each payment`
            : "Not in the split rule yet"}
        </p>
      </div>
      <p className="mt-1 text-sm">
        <Amount>{formatUsdc(progress.collected)}</Amount>
        <span className="text-foreground/50">
          {" "}
          / <Amount>{formatUsdc(goal.montoMeta)}</Amount> USDC · by{" "}
          {new Date(Number(goal.vencimiento) * 1000).toLocaleDateString()}
        </span>
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-accent">
        <motion.div
          className="h-full origin-left rounded-full bg-sun"
          initial={false}
          animate={{ scaleX: progress.progressBps / 10_000 }}
          transition={{ type: "spring", bounce: 0, visualDuration: 0.4 }}
        />
      </div>
    </li>
  );
}
