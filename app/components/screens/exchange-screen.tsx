"use client";

import type { Address } from "@solana/kit";
import { useCallback, useMemo, useState } from "react";
import catalogJson from "../../../agent/routes/catalog.json";
import {
  EstadoAcuerdo,
  ModoExcedente,
  TipoBoveda,
} from "../../generated/solvex";
import { parseUsdc } from "../../lib/domain/money";
import { quoteRoutes, type RouteCatalog } from "../../lib/domain/routes";
import { PERSONAS } from "../../lib/solvex/personas";
import { useReader, useSolvex } from "../../lib/solvex/provider";
import { useAccount, useTx } from "../../lib/solvex/use-tx";
import { TID } from "../../lib/testids";
import {
  AgreementActions,
  type DivertState,
} from "../solvex/agreement-actions";
import { RoutesView } from "../solvex/routes-view";
import { Button, Card, Field } from "../ui/primitives";
import { ScreenHeader, SignsAs, TxFor, who } from "./shared";

// Simulated catalog owned by the agent (agent/routes/catalog.json, owner C).
const catalog = catalogJson as RouteCatalog;
const AGENT_ADDRESS = process.env.NEXT_PUBLIC_SOLVEX_AGENT as
  Address | undefined;
const STATE_LABEL: Record<EstadoAcuerdo, string> = {
  [EstadoAcuerdo.Creado]: "Created, waiting for the payee",
  [EstadoAcuerdo.Aceptado]: "Accepted, waiting for the agent's route",
  [EstadoAcuerdo.RutaRegistrada]: "Route registered, waiting for delivery",
};

export function ExchangeScreen() {
  const { as, mode, actor, remember, version, bump } = useSolvex();
  const reader = useReader();
  const tx = useTx(bump);

  // Mock mode plays every role with the demo personas; kit mode signs with the wallet.
  const roles = useMemo(
    () =>
      mode === "mock"
        ? {
            payer: PERSONAS.clienta.address,
            payee: PERSONAS.lucia.address,
            agent: PERSONAS.agente.address,
          }
        : { payer: actor, payee: actor, agent: AGENT_ADDRESS ?? null },
    [mode, actor]
  );
  const divertTarget = PERSONAS.atacante.address;

  const [payeeVault, setPayeeVault] = useState<Address | null>(null);
  const [agreement, setAgreement] = useState<Address | null>(null);
  const [rail, setRail] = useState("sepa");
  const [amount, setAmount] = useState("300");
  const [routeId, setRouteId] = useState<string | null>(null);
  const [divert, setDivert] = useState<DivertState>({ status: "idle" });
  const [closed, setClosed] = useState(false);

  const monto = useMemo(() => {
    try {
      return parseUsdc(amount);
    } catch {
      return null;
    }
  }, [amount]);
  const quotes = useMemo(
    () =>
      monto
        ? quoteRoutes(catalog, {
            origenRiel: rail,
            destinoRiel: "solana",
            monto,
          })
        : [],
    [rail, monto]
  );
  const route = quotes.find((q) => q.id === routeId) ?? null;

  const loadAgreement = useCallback(
    () =>
      reader && agreement
        ? reader.getAcuerdo(agreement)
        : Promise.resolve(null),
    [reader, agreement]
  );
  const { data: acuerdo } = useAccount(loadAgreement, version);
  const estado = acuerdo?.data.estado;

  const busy = tx.pending !== null;

  const createPayeeVault = async () => {
    const client = as(roles.payee);
    if (!client || !roles.payee || !roles.agent) return;
    const result = await tx.run("crear_boveda", () =>
      client.crearBoveda({
        id: BigInt(Date.now()),
        tipo: TipoBoveda.SolarExchange,
        nombre: "Payments",
        destinatario: roles.payee!,
        montoMeta: 0n,
        vencimiento: 0n,
        diasGracia: 0,
        periodo: 0n,
        modoExcedente: ModoExcedente.Reintegrar,
        miembros: [{ wallet: roles.payee!, cuota: 0n }],
        agente: roles.agent!,
        destinosPermitidos: [roles.payee!],
        montoMaximo: 10_000_000_000n,
      })
    );
    if (result) {
      setPayeeVault(result.boveda);
      remember({
        kind: "payee-vault",
        address: result.boveda,
        label: "Payments",
      });
    }
  };

  const createAgreement = async () => {
    const client = as(roles.payer);
    if (!client || !payeeVault || !roles.payee || !monto || !route) return;
    const result = await tx.run("crear_acuerdo", () =>
      client.crearAcuerdo({
        id: BigInt(Date.now()),
        cobrador: roles.payee!,
        bovedaCobrador: payeeVault,
        monto,
        monedaOrigen: route.path[0],
        monedaDestino: route.path[route.path.length - 1],
        plazo: BigInt(Math.floor(Date.now() / 1000) + 3600),
      })
    );
    if (result) {
      setAgreement(result.acuerdo);
      setClosed(false);
      remember({ kind: "agreement", address: result.acuerdo, label: route.id });
    }
  };

  const run = (
    role: Address | null,
    action: string,
    fn: (
      c: NonNullable<ReturnType<typeof as>>
    ) => Promise<{ signature: string }>
  ) => {
    const client = as(role);
    if (client) return tx.run(action, () => fn(client));
  };

  const confirm = async () => {
    if (!agreement) return;
    const result = await run(roles.payee, "confirmar_entrega", (c) =>
      c.confirmarEntrega({ acuerdo: agreement })
    );
    if (result) setClosed(true);
  };

  const attemptDivert = async () => {
    const client = as(roles.agent);
    if (!client || !agreement) return;
    setDivert({ status: "pending" });
    try {
      await client.ejecutarRuta({
        acuerdo: agreement,
        rutaId: "send-everything",
        destino: divertTarget,
      });
      setDivert({ status: "accepted" });
    } catch (error) {
      setDivert({ status: "rejected", error });
    }
  };

  const status = closed
    ? "Delivered and closed"
    : estado !== undefined
      ? STATE_LABEL[estado]
      : "Not created";

  return (
    <>
      <ScreenHeader
        title="SolarExchange"
        lead="Cross-border payments that arrive or are refunded. The agent proposes routes and registers one, but only the payee's confirmar_entrega moves the escrow, and the policy bounds where the agent can send it."
      />

      <div className="flex flex-col gap-6">
        <Card>
          <Step
            n={1}
            title="Payee vault and agent policy"
            signer={roles.payee}
          />
          <p className="mb-3 text-xs text-foreground/50">
            Allowed destination: {who(roles.payee)}. Agent: {who(roles.agent)}.
          </p>
          <Button
            data-testid={TID.payeeVaultCreate}
            disabled={busy || !!payeeVault || !as(roles.payee) || !roles.agent}
            onClick={createPayeeVault}
          >
            {payeeVault ? "Vault ready" : "Create payee vault"}
          </Button>
          <div className="mt-3">
            <TxFor action="crear_boveda" outcome={tx.last("crear_boveda")} />
          </div>
        </Card>

        <Card>
          <Step n={2} title="Routes from the agent" />
          <div className="mb-4 grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-xs font-medium text-foreground/70">
              Payer has
              <select
                data-testid={TID.quoteRail}
                value={rail}
                onChange={(e) => setRail(e.target.value)}
                className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
              >
                {catalog.rieles
                  .filter((r) => r.tipo !== "onchain")
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nombre} ({r.moneda})
                    </option>
                  ))}
              </select>
            </label>
            <Field
              id="quote-amount"
              label="Amount (USDC equivalent)"
              inputMode="decimal"
              data-testid={TID.quoteAmount}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              error={monto ? undefined : "Enter an amount in USDC."}
            />
          </div>
          <RoutesView
            quotes={quotes}
            selectedId={routeId}
            onSelect={setRouteId}
            disabled={busy}
          />
          <p className="mt-3 text-xs text-foreground/40">{catalog.nota}</p>
        </Card>

        <Card>
          <Step n={3} title="Payment agreement" />
          <p data-testid={TID.agreementStatus} className="mb-3 text-sm">
            Status: <span className="font-medium">{status}</span>
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              data-testid={TID.agreementCreate}
              disabled={
                busy ||
                !payeeVault ||
                !route ||
                !as(roles.payer) ||
                (!!agreement && !closed)
              }
              onClick={createAgreement}
            >
              Create agreement and fund escrow
            </Button>
            <SignsAs address={roles.payer} />
            <Button
              variant="secondary"
              data-testid={TID.agreementAccept}
              disabled={
                busy ||
                closed ||
                estado !== EstadoAcuerdo.Creado ||
                !as(roles.payee)
              }
              onClick={() =>
                agreement &&
                run(roles.payee, "aceptar_acuerdo", (c) =>
                  c.aceptarAcuerdo({ acuerdo: agreement })
                )
              }
            >
              Payee accepts
            </Button>
            <SignsAs address={roles.payee} />
            <Button
              variant="secondary"
              data-testid={TID.agentRegisterRoute}
              disabled={
                busy ||
                closed ||
                estado !== EstadoAcuerdo.Aceptado ||
                !route ||
                !as(roles.agent) ||
                !roles.payee
              }
              onClick={() =>
                agreement &&
                route &&
                run(roles.agent, "ejecutar_ruta", (c) =>
                  c.ejecutarRuta({
                    acuerdo: agreement,
                    rutaId: route.id,
                    destino: roles.payee!,
                  })
                )
              }
            >
              Agent registers route
            </Button>
            <SignsAs address={roles.agent} />
          </div>
          <div className="mt-3 flex flex-col gap-2">
            <TxFor action="crear_acuerdo" outcome={tx.last("crear_acuerdo")} />
            <TxFor
              action="aceptar_acuerdo"
              outcome={tx.last("aceptar_acuerdo")}
            />
            <TxFor action="ejecutar_ruta" outcome={tx.last("ejecutar_ruta")} />
          </div>
        </Card>

        <Card>
          <Step n={4} title="Delivery and security check" />
          <AgreementActions
            canConfirm={
              !closed &&
              estado === EstadoAcuerdo.RutaRegistrada &&
              !!as(roles.payee)
            }
            onConfirm={confirm}
            onDivertAttempt={attemptDivert}
            divert={divert}
            busy={busy || !agreement || closed || !as(roles.agent)}
          />
          <div className="mt-3">
            <TxFor
              action="confirmar_entrega"
              outcome={tx.last("confirmar_entrega")}
            />
          </div>
        </Card>
      </div>
    </>
  );
}

function Step({
  n,
  title,
  signer,
}: {
  n: number;
  title: string;
  signer?: Address | null;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-lg font-semibold">
        <span className="mr-2 font-mono text-sm text-sun-text">0{n}</span>
        {title}
      </h2>
      {signer !== undefined ? <SignsAs address={signer} /> : null}
    </div>
  );
}
