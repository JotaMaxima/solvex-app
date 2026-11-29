import type { Address } from "@solana/kit";
import { none } from "@solana/kit";
import { describe, expect, it } from "vitest";
import {
  BOVEDA_DISCRIMINATOR,
  EstadoBoveda,
  ModoExcedente,
  TipoBoveda,
  type Boveda,
  type Miembro,
} from "../../generated/solvex";
import { getMemberStatus, getVaultPhase, getVaultProgress } from "./vault";

const USDC = 1_000_000n;
const DAY = 86_400n;
const A = "11111111111111111111111111111112" as Address;
const B = "11111111111111111111111111111113" as Address;

function member(over: Partial<Miembro> = {}): Miembro {
  return {
    wallet: A,
    cuota: 100n * USDC,
    aportado: 0n,
    deuda: 0n,
    saldoFavor: 0n,
    aproboDestinatario: false,
    reintegrado: false,
    ...over,
  };
}

function vault(over: Partial<Boveda> = {}): Boveda {
  return {
    discriminator: BOVEDA_DISCRIMINATOR,
    creador: A,
    id: 1n,
    tipo: TipoBoveda.SolarSplit,
    estado: EstadoBoveda.Activa,
    nombre: "Depto 3B",
    mint: A,
    destinatario: B,
    montoMeta: 300n * USDC,
    vencimiento: 1_000n,
    diasGracia: 3,
    periodo: 0n,
    modoExcedente: ModoExcedente.Reintegrar,
    totalAportado: 0n,
    miembros: [member()],
    destinatarioPropuesto: none(),
    bump: 255,
    ...over,
  };
}

describe("member quota, debt and credit", () => {
  it("owes the plain quota when there is no debt or credit", () => {
    const s = getMemberStatus(member({ aportado: 40n * USDC }));
    expect(s.due).toBe(100n * USDC);
    expect(s.pending).toBe(60n * USDC);
    expect(s.surplus).toBe(0n);
    expect(s.paid).toBe(false);
  });

  it("adds previous debt to the quota", () => {
    const s = getMemberStatus(member({ deuda: 30n * USDC }));
    expect(s.due).toBe(130n * USDC);
    expect(s.pending).toBe(130n * USDC);
  });

  it("discounts credit in favor from the quota, never below zero", () => {
    expect(getMemberStatus(member({ saldoFavor: 25n * USDC })).due).toBe(
      75n * USDC
    );
    expect(getMemberStatus(member({ saldoFavor: 500n * USDC })).due).toBe(0n);
  });

  it("reports what a member paid over their quota as surplus", () => {
    const s = getMemberStatus(member({ aportado: 120n * USDC }));
    expect(s.pending).toBe(0n);
    expect(s.surplus).toBe(20n * USDC);
    expect(s.paid).toBe(true);
  });

  it("marks surplus as settled once it was returned", () => {
    const s = getMemberStatus(
      member({ aportado: 120n * USDC, reintegrado: true })
    );
    expect(s.surplus).toBe(20n * USDC);
    expect(s.surplusReturned).toBe(true);
  });
});

describe("pool progress", () => {
  it("reports collected, missing and progress in basis points", () => {
    const p = getVaultProgress(vault({ totalAportado: 150n * USDC }));
    expect(p.collected).toBe(150n * USDC);
    expect(p.missing).toBe(150n * USDC);
    expect(p.progressBps).toBe(5_000);
    expect(p.complete).toBe(false);
  });

  it("caps progress at 100% and missing at zero when overpaid", () => {
    const p = getVaultProgress(vault({ totalAportado: 320n * USDC }));
    expect(p.missing).toBe(0n);
    expect(p.progressBps).toBe(10_000);
    expect(p.complete).toBe(true);
  });

  it("treats a zero target as complete", () => {
    expect(getVaultProgress(vault({ montoMeta: 0n })).complete).toBe(true);
  });
});

describe("vault phase (SolarSplit)", () => {
  const full = { totalAportado: 300n * USDC };

  it("is collecting before the due date", () => {
    expect(getVaultPhase(vault(full), 999n).phase).toBe("collecting");
  });

  it("can be released at the due date when the pool is full", () => {
    const r = getVaultPhase(vault(full), 1_000n);
    expect(r.phase).toBe("releasable");
    expect(r.canRelease).toBe(true);
  });

  it("stays in grace while incomplete and inside the grace days", () => {
    const r = getVaultPhase(vault(), 1_000n + 3n * DAY);
    expect(r.phase).toBe("grace");
    expect(r.canRelease).toBe(false);
    expect(r.canCancel).toBe(false);
  });

  it("can still be released during grace once the pool fills", () => {
    expect(getVaultPhase(vault(full), 1_000n + DAY).canRelease).toBe(true);
  });

  it("can be cancelled by any member after the grace days if incomplete", () => {
    const r = getVaultPhase(vault(), 1_000n + 3n * DAY + 1n);
    expect(r.phase).toBe("cancellable");
    expect(r.canCancel).toBe(true);
  });

  it("follows the on-chain state once released or cancelled", () => {
    expect(
      getVaultPhase(vault({ estado: EstadoBoveda.Liberada }), 0n).phase
    ).toBe("released");
    expect(
      getVaultPhase(vault({ estado: EstadoBoveda.Cancelada }), 0n).phase
    ).toBe("cancelled");
    expect(
      getVaultPhase(vault({ estado: EstadoBoveda.Liberada, ...full }), 2_000n)
        .canRelease
    ).toBe(false);
  });
});

describe("vault phase (SolarVault goal)", () => {
  const goal = { tipo: TipoBoveda.SolarVault, montoMeta: 900n * USDC };

  it("is releasable when the goal amount is reached before the date", () => {
    expect(
      getVaultPhase(vault({ ...goal, totalAportado: 900n * USDC }), 0n)
        .canRelease
    ).toBe(true);
  });

  it("is releasable at the date even if the goal is not reached", () => {
    expect(
      getVaultPhase(vault({ ...goal, totalAportado: 10n }), 1_000n).canRelease
    ).toBe(true);
  });

  it("is collecting before both the date and the goal", () => {
    expect(
      getVaultPhase(vault({ ...goal, totalAportado: 10n }), 10n).phase
    ).toBe("collecting");
  });

  it("is never cancellable", () => {
    expect(getVaultPhase(vault(goal), 10n ** 9n).canCancel).toBe(false);
  });
});
