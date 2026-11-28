// @vitest-environment jsdom
import { none } from "@solana/kit";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  BOVEDA_DISCRIMINATOR,
  EstadoBoveda,
  ModoExcedente,
  TipoBoveda,
  type Boveda,
} from "../../generated/solvex";
import { PERSONAS } from "../../lib/solvex/personas";
import { TID } from "../../lib/testids";
import { PoolStatus } from "./pool-status";

const USDC = 1_000_000n;
const { lucia, martin, sofia, propietario } = PERSONAS;

function group(over: Partial<Boveda> = {}): Boveda {
  const m = (
    wallet: typeof lucia.address,
    aportado: bigint,
    reintegrado = false
  ) => ({
    wallet,
    cuota: 100n * USDC,
    aportado,
    deuda: 0n,
    saldoFavor: 0n,
    aproboDestinatario: false,
    reintegrado,
  });
  return {
    discriminator: BOVEDA_DISCRIMINATOR,
    creador: lucia.address,
    id: 1n,
    tipo: TipoBoveda.SolarSplit,
    estado: EstadoBoveda.Activa,
    nombre: "Depto 3B",
    mint: lucia.address,
    destinatario: propietario.address,
    montoMeta: 300n * USDC,
    vencimiento: 1_000n,
    diasGracia: 3,
    periodo: 0n,
    modoExcedente: ModoExcedente.Reintegrar,
    totalAportado: 320n * USDC,
    miembros: [
      m(lucia.address, 100n * USDC),
      m(martin.address, 120n * USDC),
      m(sofia.address, 100n * USDC),
    ],
    destinatarioPropuesto: none(),
    bump: 255,
    ...over,
  };
}

const noop = () => {};

describe("PoolStatus", () => {
  it("shows collected vs target and each member's pending amount and surplus", () => {
    render(
      <PoolStatus
        boveda={group({
          totalAportado: 150n * USDC,
          miembros: group().miembros.map((m, i) => ({
            ...m,
            aportado: i === 0 ? 150n * USDC : 0n,
          })),
        })}
        now={0n}
        onRelease={noop}
        onRefundSurplus={noop}
      />
    );
    expect(screen.getByTestId(TID.poolCollected)).toHaveTextContent("150.00");
    expect(screen.getByTestId(TID.poolTarget)).toHaveTextContent("300.00");
    expect(screen.getByTestId(TID.poolPhase)).toHaveTextContent("Collecting");
    expect(
      screen.getByTestId(TID.memberPending(martin.address))
    ).toHaveTextContent("100.00");
    expect(
      screen.getByTestId(TID.memberSurplus(lucia.address))
    ).toHaveTextContent("50.00");
    expect(
      within(screen.getByTestId(TID.memberRow(lucia.address))).getByText(
        "Lucía"
      )
    ).toBeInTheDocument();
  });

  it("keeps the backup release button disabled until the rule is met", () => {
    render(
      <PoolStatus
        boveda={group()}
        now={999n}
        onRelease={noop}
        onRefundSurplus={noop}
      />
    );
    expect(screen.getByTestId(TID.releaseButton)).toBeDisabled();
  });

  it("calls liberar from the backup button once due with a full pool", async () => {
    const onRelease = vi.fn();
    render(
      <PoolStatus
        boveda={group()}
        now={1_000n}
        onRelease={onRelease}
        onRefundSurplus={noop}
      />
    );
    expect(screen.getByTestId(TID.poolPhase)).toHaveTextContent(
      "Ready to release"
    );
    await userEvent.click(screen.getByTestId(TID.releaseButton));
    expect(onRelease).toHaveBeenCalledOnce();
  });

  it("offers to refund surplus after release only to members who overpaid", async () => {
    const onRefundSurplus = vi.fn();
    render(
      <PoolStatus
        boveda={group({ estado: EstadoBoveda.Liberada })}
        now={2_000n}
        onRelease={noop}
        onRefundSurplus={onRefundSurplus}
      />
    );
    expect(screen.getByTestId(TID.poolPhase)).toHaveTextContent("Released");
    expect(
      screen.queryByTestId(TID.refundSurplusButton(lucia.address))
    ).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByTestId(TID.refundSurplusButton(martin.address))
    );
    expect(onRefundSurplus).toHaveBeenCalledWith(martin.address);
  });

  it("hides the refund once surplus was returned or kept as credit", () => {
    const returned = group({
      estado: EstadoBoveda.Liberada,
      miembros: group().miembros.map((m) => ({ ...m, reintegrado: true })),
    });
    const { rerender } = render(
      <PoolStatus
        boveda={returned}
        now={2_000n}
        onRelease={noop}
        onRefundSurplus={noop}
      />
    );
    expect(
      screen.queryByTestId(TID.refundSurplusButton(martin.address))
    ).not.toBeInTheDocument();
    rerender(
      <PoolStatus
        boveda={group({
          estado: EstadoBoveda.Liberada,
          modoExcedente: ModoExcedente.SaldoFavor,
        })}
        now={2_000n}
        onRelease={noop}
        onRefundSurplus={noop}
      />
    );
    expect(
      screen.queryByTestId(TID.refundSurplusButton(martin.address))
    ).not.toBeInTheDocument();
  });
});
