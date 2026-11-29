import { describe, expect, it } from "vitest";
import { decidirAlerta, debeLiberar } from "./release-policy";
import { EstadoBoveda, TipoBoveda } from "./solvex";
import { AHORA, DIA, WALLETS, bovedaFixture, miembro } from "./test-fixtures";

const CUOTA = 100_000_000n;
const completa = () =>
  bovedaFixture({
    miembros: [
      miembro(WALLETS.lucia, CUOTA, CUOTA),
      miembro(WALLETS.martin, CUOTA, CUOTA),
      miembro(WALLETS.sofia, CUOTA, CUOTA),
    ],
  });
const incompleta = () =>
  bovedaFixture({
    miembros: [
      miembro(WALLETS.lucia, CUOTA, CUOTA),
      miembro(WALLETS.martin, CUOTA, 40_000_000n),
      miembro(WALLETS.sofia, CUOTA, CUOTA),
    ],
  });

describe("debeLiberar (vencida y completa)", () => {
  it("releases a due and complete pool", () => {
    expect(debeLiberar(completa(), AHORA + 1n)).toBe(true);
  });

  it("releases at the exact due second", () => {
    expect(debeLiberar(completa(), AHORA)).toBe(true);
  });

  it("releases during the grace days as soon as the pool completes", () => {
    expect(debeLiberar(completa(), AHORA + 2n * DIA)).toBe(true);
  });

  it("does not release before the due date even if complete", () => {
    expect(debeLiberar(completa(), AHORA - 1n)).toBe(false);
  });

  it("does not release a due but incomplete pool", () => {
    expect(debeLiberar(incompleta(), AHORA + 1n)).toBe(false);
  });

  it("does not call liberar again once released or cancelled", () => {
    const liberada = { ...completa(), estado: EstadoBoveda.Liberada };
    const cancelada = { ...completa(), estado: EstadoBoveda.Cancelada };
    expect(debeLiberar(liberada, AHORA + 1n)).toBe(false);
    expect(debeLiberar(cancelada, AHORA + 1n)).toBe(false);
  });
});

describe("decidirAlerta (5 days before, off-chain)", () => {
  it("alerts the members who already paid when the pool is incomplete 5 days before", () => {
    const decision = decidirAlerta(incompleta(), AHORA - 5n * DIA);
    expect(decision).toEqual({
      enviar: true,
      destinatarios: [WALLETS.lucia, WALLETS.sofia],
      faltante: 60_000_000n,
      vencimiento: AHORA,
    });
  });

  it("keeps alerting inside the 5-day window until the due date", () => {
    expect(decidirAlerta(incompleta(), AHORA - 1n).enviar).toBe(true);
  });

  it("does not alert earlier than 5 days before", () => {
    expect(decidirAlerta(incompleta(), AHORA - 5n * DIA - 1n)).toEqual({ enviar: false });
  });

  it("does not alert once the due date is reached", () => {
    expect(decidirAlerta(incompleta(), AHORA)).toEqual({ enviar: false });
  });

  it("does not alert a complete pool", () => {
    expect(decidirAlerta(completa(), AHORA - 5n * DIA)).toEqual({ enviar: false });
  });

  it("does not alert when nobody has paid the full quota yet", () => {
    const nadie = bovedaFixture({
      miembros: [miembro(WALLETS.lucia, CUOTA, 1n), miembro(WALLETS.martin, CUOTA)],
    });
    expect(decidirAlerta(nadie, AHORA - DIA)).toEqual({ enviar: false });
  });

  it("only alerts SolarSplit groups that are still active", () => {
    const meta = { ...incompleta(), tipo: TipoBoveda.SolarVault };
    const cancelada = { ...incompleta(), estado: EstadoBoveda.Cancelada };
    expect(decidirAlerta(meta, AHORA - DIA)).toEqual({ enviar: false });
    expect(decidirAlerta(cancelada, AHORA - DIA)).toEqual({ enviar: false });
  });
});
