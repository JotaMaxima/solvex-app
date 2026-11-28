"use client";

import Link from "next/link";
import { useState } from "react";
import { PERSONAS } from "../../lib/solvex/personas";
import { useSolvex } from "../../lib/solvex/provider";
import type { CrearBovedaParams } from "../../lib/solvex/types";
import { useTx } from "../../lib/solvex/use-tx";
import { TID } from "../../lib/testids";
import type { CreateGroupInput } from "../../lib/domain/create-group";
import { CreateGroupForm } from "../solvex/create-group-form";
import { Button, Card } from "../ui/primitives";
import { ActingAs, ScreenHeader, TxFor } from "./shared";

const DEMO: CreateGroupInput = {
  name: "Depto 3B",
  recipient: PERSONAS.propietario.address,
  dueInMinutes: "2",
  graceDays: "3",
  surplusMode: "refund",
  members: [
    { wallet: PERSONAS.lucia.address, quota: "100" },
    { wallet: PERSONAS.martin.address, quota: "100" },
    { wallet: PERSONAS.sofia.address, quota: "100" },
  ],
};

export function SplitScreen() {
  const { as, actor, mode, known, remember, bump } = useSolvex();
  const tx = useTx(bump);
  const [formKey, setFormKey] = useState(0);
  const [defaults, setDefaults] = useState<CreateGroupInput | undefined>();
  const groups = known.filter((k) => k.kind === "group");

  const create = async (params: CrearBovedaParams) => {
    const client = as(actor);
    if (!client) return;
    const result = await tx.run("crear_boveda", () =>
      client.crearBoveda(params)
    );
    if (result)
      remember({ kind: "group", address: result.boveda, label: params.nombre });
  };

  return (
    <>
      <ScreenHeader
        title="SolarSplit"
        lead="A group pot that pays itself. Members and quotas are fixed when the group is created; each member deposits whenever they want, even in parts. At the due date the full pool pays the recipient."
      >
        <ActingAs />
      </ScreenHeader>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Create group</h2>
            {mode === "mock" ? (
              <Button
                variant="ghost"
                className="h-8 text-xs"
                data-testid={TID.fillDemoData}
                onClick={() => {
                  setDefaults(DEMO);
                  setFormKey((k) => k + 1);
                }}
              >
                Fill demo data
              </Button>
            ) : null}
          </div>
          <CreateGroupForm
            key={formKey}
            defaults={defaults}
            onSubmit={create}
            now={() => BigInt(Math.floor(Date.now() / 1000))}
            nextId={() => BigInt(Date.now())}
            disabled={!actor || tx.pending !== null}
          />
          <div className="mt-4">
            <TxFor action="crear_boveda" outcome={tx.last("crear_boveda")} />
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-semibold">Your groups</h2>
          {groups.length ? (
            <ul className="flex flex-col gap-2">
              {groups.map((g) => (
                <li key={g.address}>
                  <Link
                    href={`/split/${g.address}`}
                    data-testid={TID.groupLink(g.address)}
                    className="block rounded-lg border border-border px-3 py-2 text-sm hover:border-sun"
                  >
                    {g.label}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-foreground/50">
              No groups yet in this session.
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
