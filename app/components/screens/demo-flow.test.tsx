// @vitest-environment jsdom
import type { Address } from "@solana/kit";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PERSONAS } from "../../lib/solvex/personas";
import { SolvexProvider } from "../../lib/solvex/provider";
import { TID } from "../../lib/testids";
import { WalletProvider } from "../../lib/wallet/context";
import { ClusterProvider } from "../cluster-context";
import { ExchangeScreen } from "./exchange-screen";
import { GroupScreen } from "./group-screen";
import { SplitScreen } from "./split-screen";
import { VaultScreen } from "./vault-screen";

function Providers({ children }: { children: ReactNode }) {
  return (
    <ClusterProvider>
      <WalletProvider>
        <SolvexProvider>{children}</SolvexProvider>
      </WalletProvider>
    </ClusterProvider>
  );
}

afterEach(() => vi.restoreAllMocks());

describe("demo flow on the mock adapter", () => {
  it("creates Depto 3B, takes contributions, releases and refunds the surplus", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<SplitScreen />, { wrapper: Providers });
    await user.click(screen.getByTestId(TID.fillDemoData));
    await user.click(screen.getByTestId(TID.createGroupSubmit));

    const created = await screen.findByTestId(TID.txSignature);
    expect(created).toHaveAttribute("data-action", "crear_boveda");
    const link = screen.getByRole("link", { name: "Depto 3B" });
    const address = link.getAttribute("href")!.split("/").pop() as Address;
    expect(link).toHaveAttribute("data-testid", TID.groupLink(address));
    unmount();

    render(<GroupScreen address={address} />, { wrapper: Providers });
    await screen.findByTestId(TID.poolStatus);

    for (const [persona, amount] of [
      [PERSONAS.lucia, "100"],
      [PERSONAS.martin, "60"],
      [PERSONAS.martin, "60"],
      [PERSONAS.sofia, "100"],
    ] as const) {
      await user.selectOptions(
        screen.getByTestId(TID.actingAs),
        persona.address
      );
      await user.type(screen.getByTestId(TID.contributeAmount), amount);
      await user.click(screen.getByTestId(TID.contributeSubmit));
      await waitFor(() =>
        expect(screen.getByTestId(TID.txSignature)).toHaveAttribute(
          "data-action",
          "aportar"
        )
      );
    }

    expect(screen.getByTestId(TID.poolCollected)).toHaveTextContent("320.00");
    expect(
      screen.getByTestId(TID.memberSurplus(PERSONAS.martin.address))
    ).toHaveTextContent("20.00");
    expect(screen.getByTestId(TID.releaseButton)).toBeDisabled();

    // Jump past the due date (2 minutes) and remount so the clock re-reads.
    const later = Date.now() + 3 * 60_000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    await waitFor(
      () => expect(screen.getByTestId(TID.releaseButton)).toBeEnabled(),
      { timeout: 2_500 }
    );

    await user.click(screen.getByTestId(TID.releaseButton));
    await waitFor(() =>
      expect(screen.getByTestId(TID.poolPhase)).toHaveTextContent("Released")
    );

    await user.click(
      screen.getByTestId(TID.refundSurplusButton(PERSONAS.martin.address))
    );
    await waitFor(() =>
      expect(
        screen.queryByTestId(TID.refundSurplusButton(PERSONAS.martin.address))
      ).not.toBeInTheDocument()
    );
    expect(
      screen
        .getAllByTestId(TID.txSignature)
        .map((el) => el.getAttribute("data-action"))
    ).toEqual(expect.arrayContaining(["liberar", "reintegrar_excedente"]));
  });

  it("runs SolarExchange: the divert attempt is rejected and the payee confirms delivery", async () => {
    const user = userEvent.setup();
    render(<ExchangeScreen />, { wrapper: Providers });

    await user.click(screen.getByTestId(TID.payeeVaultCreate));
    await user.click(
      await screen.findByTestId(TID.routeSelect("sepa-eurc-usdc-wallet"))
    );
    await user.click(screen.getByTestId(TID.agreementCreate));
    await waitFor(() =>
      expect(screen.getByTestId(TID.agreementAccept)).toBeEnabled()
    );
    await user.click(screen.getByTestId(TID.agreementAccept));
    await waitFor(() =>
      expect(screen.getByTestId(TID.agentRegisterRoute)).toBeEnabled()
    );
    await user.click(screen.getByTestId(TID.agentRegisterRoute));
    await waitFor(() =>
      expect(screen.getByTestId(TID.confirmDeliveryButton)).toBeEnabled()
    );

    await user.click(screen.getByTestId(TID.divertAttemptButton));
    const result = await screen.findByTestId(TID.divertResult);
    expect(result).toHaveAttribute("data-status", "rejected");
    expect(result).toHaveTextContent("DestinationNotAllowed");

    await user.click(screen.getByTestId(TID.confirmDeliveryButton));
    await waitFor(() =>
      expect(screen.getByTestId(TID.agreementStatus)).toHaveTextContent(
        "Delivered and closed"
      )
    );
    expect(
      screen
        .getAllByTestId(TID.txSignature)
        .some((el) => el.getAttribute("data-action") === "confirmar_entrega")
    ).toBe(true);
  });

  it("offers only vaults as split destinations (the program rejects plain wallets)", async () => {
    const user = userEvent.setup();
    render(<VaultScreen />, { wrapper: Providers });
    await user.type(screen.getByTestId(TID.goalName), "Notebook");
    await user.type(screen.getByTestId(TID.goalTarget), "900");
    await user.type(screen.getByTestId(TID.goalDueDate), "2099-03-31");
    await user.click(screen.getByTestId(TID.goalSubmit));
    await screen.findByTestId(TID.splitRuleForm);
    expect(screen.getByLabelText("Notebook goal (%)")).toBeInTheDocument();
    expect(screen.queryByLabelText("My wallet (%)")).not.toBeInTheDocument();
  });
});
