// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SOLVEX_ERROR__DESTINATION_NOT_ALLOWED } from "../../generated/solvex";
import type { RouteQuote } from "../../lib/domain/routes";
import { TID } from "../../lib/testids";
import { ProgramRuleError } from "../../lib/tx";
import { AgreementActions } from "./agreement-actions";
import { RoutesView } from "./routes-view";

const quotes: RouteQuote[] = [
  {
    id: "sepa-eurc-usdc-wallet",
    path: ["EUR", "EURC", "USDC"],
    providers: ["simulated-onramp-eu", "jupiter"],
    originRail: "SEPA",
    destinationRail: "Solana wallet",
    fee: 1_800_000n,
    received: 298_200_000n,
    minutes: 15,
    onchain: true,
    feeBps: 60,
  },
  {
    id: "sepa-eurc-usdc-cvu",
    path: ["EUR", "EURC", "USDC", "ARS"],
    providers: ["simulated-onramp-eu", "jupiter", "simulated-offramp-ar"],
    originRail: "SEPA",
    destinationRail: "CVU",
    fee: 3_600_000n,
    received: 296_400_000n,
    minutes: 45,
    onchain: false,
    feeBps: 120,
  },
];

describe("RoutesView", () => {
  it("shows cost, amount received and time for every route", () => {
    render(<RoutesView quotes={quotes} onSelect={vi.fn()} />);
    const first = within(
      screen.getByTestId(TID.routeOption("sepa-eurc-usdc-wallet"))
    );
    expect(first.getByText("EUR → EURC → USDC")).toBeInTheDocument();
    expect(first.getByText("1.80 USDC")).toBeInTheDocument();
    expect(first.getByText("298.20 USDC")).toBeInTheDocument();
    expect(first.getByText("~15 min")).toBeInTheDocument();
    expect(
      within(
        screen.getByTestId(TID.routeOption("sepa-eurc-usdc-cvu"))
      ).getByText(/Off-chain step/)
    ).toBeInTheDocument();
  });

  it("lets the parties pick a route and marks it as chosen", async () => {
    const onSelect = vi.fn();
    const { rerender } = render(
      <RoutesView quotes={quotes} onSelect={onSelect} />
    );
    await userEvent.click(
      screen.getByTestId(TID.routeSelect("sepa-eurc-usdc-wallet"))
    );
    expect(onSelect).toHaveBeenCalledWith("sepa-eurc-usdc-wallet");
    rerender(
      <RoutesView
        quotes={quotes}
        selectedId="sepa-eurc-usdc-wallet"
        onSelect={onSelect}
      />
    );
    expect(
      screen.getByTestId(TID.routeOption("sepa-eurc-usdc-wallet"))
    ).toHaveAttribute("aria-current", "true");
  });

  it("says so when there is no route for the corridor", () => {
    render(<RoutesView quotes={[]} onSelect={vi.fn()} />);
    expect(screen.getByText(/No route for this corridor/)).toBeInTheDocument();
  });
});

describe("AgreementActions", () => {
  it("lets the payee confirm delivery once a route is registered", async () => {
    const onConfirm = vi.fn();
    render(
      <AgreementActions
        canConfirm
        onConfirm={onConfirm}
        onDivertAttempt={vi.fn()}
        divert={{ status: "idle" }}
      />
    );
    await userEvent.click(screen.getByTestId(TID.confirmDeliveryButton));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("disables confirmation before a route is registered", () => {
    render(
      <AgreementActions
        canConfirm={false}
        onConfirm={vi.fn()}
        onDivertAttempt={vi.fn()}
        divert={{ status: "idle" }}
      />
    );
    expect(screen.getByTestId(TID.confirmDeliveryButton)).toBeDisabled();
  });

  it("shows that the program rejected the divert attempt", async () => {
    const onDivertAttempt = vi.fn();
    const { rerender } = render(
      <AgreementActions
        canConfirm
        onConfirm={vi.fn()}
        onDivertAttempt={onDivertAttempt}
        divert={{ status: "idle" }}
      />
    );
    await userEvent.click(screen.getByTestId(TID.divertAttemptButton));
    expect(onDivertAttempt).toHaveBeenCalledOnce();
    rerender(
      <AgreementActions
        canConfirm
        onConfirm={vi.fn()}
        onDivertAttempt={onDivertAttempt}
        divert={{
          status: "rejected",
          error: new ProgramRuleError(SOLVEX_ERROR__DESTINATION_NOT_ALLOWED),
        }}
      />
    );
    const result = screen.getByTestId(TID.divertResult);
    expect(result).toHaveAttribute("data-status", "rejected");
    expect(result).toHaveTextContent("Rejected by the program");
    expect(result).toHaveTextContent("DestinationNotAllowed");
  });
});
