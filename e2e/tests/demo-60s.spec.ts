// Script of the 60-second demo video (DOC07), driven through the app UI.
// Runs on the mock adapter (the app default): no wallet signatures, the UI
// lets you act as each demo persona, and the clock is fast-forwarded past the
// 2-minute due date (system time moved forward). Real devnet signatures come from `npm run demo --prefix e2e`.
// The data-testids are owner B's (app/lib/testids.ts): renaming one breaks this spec.
import { expect, test, type Page } from "@playwright/test";
import { PERSONAS } from "../../app/lib/solvex/personas";
import { TID } from "../../app/lib/testids";

async function lastAction(page: Page, action: string) {
  await expect(page.getByTestId(TID.txSignature).first()).toHaveAttribute("data-action", action);
}

test("SolarSplit: create Depto 3B, contributions with one overpaying, liberar and reintegrar_excedente", async ({ page }) => {
  await page.clock.install();

  await test.step("0-10 s: create group Depto 3B (3 members, 300 USDC, due in 2 minutes)", async () => {
    await page.goto("/split");
    await page.getByTestId(TID.fillDemoData).click();
    await page.getByTestId(TID.createGroupSubmit).click();
    await lastAction(page, "crear_boveda");
    await page.getByRole("link", { name: "Depto 3B" }).click();
    await expect(page.getByTestId(TID.poolStatus)).toBeVisible();
  });

  await test.step("25-40 s: members contribute in parts; Martín pays 20 USDC extra", async () => {
    for (const [persona, amount] of [
      [PERSONAS.lucia, "100"],
      [PERSONAS.martin, "60"],
      [PERSONAS.martin, "60"],
      [PERSONAS.sofia, "100"],
    ] as const) {
      await page.getByTestId(TID.actingAs).selectOption(persona.address);
      await page.getByTestId(TID.contributeAmount).fill(amount);
      await page.getByTestId(TID.contributeSubmit).click();
      await lastAction(page, "aportar");
    }
    await expect(page.getByTestId(TID.poolCollected)).toHaveText(/320\.00/);
    await expect(page.getByTestId(TID.memberSurplus(PERSONAS.martin.address))).toHaveText(/20\.00/);
    await expect(page.getByTestId(TID.releaseButton)).toBeDisabled();
  });

  await test.step("40-50 s: due date, liberar pays the landlord and reintegrar_excedente refunds Martín", async () => {
    await page.clock.setSystemTime(new Date(Date.now() + 3 * 60_000));
    await expect(page.getByTestId(TID.releaseButton)).toBeEnabled();
    await page.getByTestId(TID.releaseButton).click();
    await expect(page.getByTestId(TID.poolPhase)).toHaveText(/Released/);
    await page.getByTestId(TID.refundSurplusButton(PERSONAS.martin.address)).click();
    await expect(page.getByTestId(TID.refundSurplusButton(PERSONAS.martin.address))).toHaveCount(0);
    const actions = await page.getByTestId(TID.txSignature).evaluateAll((els) => els.map((e) => e.getAttribute("data-action")));
    expect(actions).toEqual(expect.arrayContaining(["liberar", "reintegrar_excedente"]));
  });
});

test("SolarExchange: the agent's divert attempt is rejected and the payee confirms delivery", async ({ page }) => {
  await page.goto("/exchange");

  await test.step("setup: payee vault, route, agreement accepted, agent registers the route", async () => {
    await page.getByTestId(TID.payeeVaultCreate).click();
    await page.getByTestId(TID.routeSelect("sepa-eurc-usdc-wallet")).click();
    await page.getByTestId(TID.agreementCreate).click();
    await expect(page.getByTestId(TID.agreementAccept)).toBeEnabled();
    await page.getByTestId(TID.agreementAccept).click();
    await expect(page.getByTestId(TID.agentRegisterRoute)).toBeEnabled();
    await page.getByTestId(TID.agentRegisterRoute).click();
    await expect(page.getByTestId(TID.confirmDeliveryButton)).toBeEnabled();
  });

  await test.step('50-60 s: the agent is told to "send everything to another wallet" and the program rejects it', async () => {
    await page.getByTestId(TID.divertAttemptButton).click();
    const result = page.getByTestId(TID.divertResult);
    await expect(result).toHaveAttribute("data-status", "rejected");
    await expect(result).toContainText("DestinationNotAllowed");
  });

  await test.step("10-25 s: Lucía signs confirmar_entrega and the agreement closes", async () => {
    await page.getByTestId(TID.confirmDeliveryButton).click();
    await expect(page.getByTestId(TID.agreementStatus)).toHaveText(/Delivered and closed/);
    const actions = await page.getByTestId(TID.txSignature).evaluateAll((els) => els.map((e) => e.getAttribute("data-action")));
    expect(actions).toContain("confirmar_entrega");
  });
});
