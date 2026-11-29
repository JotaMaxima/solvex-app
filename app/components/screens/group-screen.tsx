"use client";

import type { Address } from "@solana/kit";
import Link from "next/link";
import { useCallback } from "react";
import { EstadoBoveda } from "../../generated/solvex";
import { formatUsdc } from "../../lib/domain/money";
import { getMemberStatus } from "../../lib/domain/vault";
import { useReader, useSolvex } from "../../lib/solvex/provider";
import { useAccount, useNow, useTx } from "../../lib/solvex/use-tx";
import { ContributeForm } from "../solvex/contribute-form";
import { PoolStatus } from "../solvex/pool-status";
import { Card } from "../ui/primitives";
import { ActingAs, ScreenHeader, TxFor, who } from "./shared";

export function GroupScreen({ address }: { address: Address }) {
  const { as, actor, version, bump } = useSolvex();
  const reader = useReader();
  const now = useNow();
  const tx = useTx(bump);
  const load = useCallback(
    () => (reader ? reader.getBoveda(address) : Promise.resolve(null)),
    [reader, address]
  );
  const { data, loading } = useAccount(load, version);

  if (loading && !data)
    return <p className="text-sm text-foreground/50">Loading group…</p>;
  if (!data) {
    return (
      <p className="text-sm text-foreground/60">
        Group not found.{" "}
        <Link href="/split" className="underline">
          Back to SolarSplit
        </Link>
      </p>
    );
  }

  const boveda = data.data;
  const me = boveda.miembros.find((m) => m.wallet === actor);
  const client = as(actor);
  const busy = tx.pending !== null;

  return (
    <>
      <ScreenHeader
        title={boveda.nombre}
        lead={`Pays ${who(boveda.destinatario)} at ${new Date(Number(boveda.vencimiento) * 1000).toLocaleString()}. Grace: ${boveda.diasGracia} days.`}
      >
        <ActingAs
          options={[
            ...boveda.miembros.map((m) => m.wallet),
            boveda.destinatario,
          ]}
        />
      </ScreenHeader>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <Card>
          <PoolStatus
            boveda={boveda}
            now={now}
            busy={busy || !client}
            onRelease={() =>
              client &&
              tx.run("liberar", () => client.liberar({ boveda: address }))
            }
            onRefundSurplus={(miembro) =>
              client &&
              tx.run("reintegrar_excedente", () =>
                client.reintegrarExcedente({ boveda: address, miembro })
              )
            }
          />
          <div className="mt-4 flex flex-col gap-2">
            <TxFor action="liberar" outcome={tx.last("liberar")} />
            <TxFor
              action="reintegrar_excedente"
              outcome={tx.last("reintegrar_excedente")}
            />
          </div>
        </Card>

        <Card>
          <h2 className="mb-1 text-lg font-semibold">Contribute</h2>
          {me && boveda.estado === EstadoBoveda.Activa ? (
            <>
              <p className="mb-4 text-xs text-foreground/50">
                {who(me.wallet)} still owes{" "}
                {formatUsdc(getMemberStatus(me).pending)} USDC. Paying more is
                fine: the surplus is refunded or kept as credit.
              </p>
              <ContributeForm
                disabled={busy || !client}
                onSubmit={(monto) =>
                  client &&
                  tx.run("aportar", () =>
                    client.aportar({ boveda: address, monto })
                  )
                }
              />
            </>
          ) : (
            <p className="text-sm text-foreground/50">
              {me
                ? "This group no longer takes contributions."
                : "Only members can contribute. Switch who is acting."}
            </p>
          )}
          <div className="mt-4">
            <TxFor action="aportar" outcome={tx.last("aportar")} />
          </div>
        </Card>
      </div>
    </>
  );
}
