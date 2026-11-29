import { describe, expect, it } from "vitest";
import { ModoExcedente, TipoBoveda } from "../../generated/solvex";
import { PERSONAS } from "../solvex/personas";
import { buildCreateGroupParams, type CreateGroupInput } from "./create-group";

const { lucia, martin, sofia, propietario } = PERSONAS;
const NOW = 1_700_000_000n;

const depto3B: CreateGroupInput = {
  name: "Depto 3B",
  recipient: propietario.address,
  dueInMinutes: "2",
  graceDays: "3",
  repeatDays: "",
  members: [
    { wallet: lucia.address, quota: "100" },
    { wallet: martin.address, quota: "100" },
    { wallet: sofia.address, quota: "100" },
  ],
};

describe("create SolarSplit group", () => {
  it("builds the crear_boveda params for Depto 3B (3 members, 300 USDC, due in 2 minutes)", () => {
    const result = buildCreateGroupParams(depto3B, { id: 7n, now: NOW });
    expect(result).toEqual({
      ok: true,
      params: {
        id: 7n,
        tipo: TipoBoveda.SolarSplit,
        nombre: "Depto 3B",
        destinatario: propietario.address,
        montoMeta: 300_000_000n,
        vencimiento: NOW + 120n,
        diasGracia: 3,
        periodo: 0n,
        modoExcedente: ModoExcedente.Reintegrar,
        miembros: [
          { wallet: lucia.address, cuota: 100_000_000n },
          { wallet: martin.address, cuota: 100_000_000n },
          { wallet: sofia.address, cuota: 100_000_000n },
        ],
      },
    });
  });

  it("repeating groups roll every N days and keep surplus as credit", () => {
    const result = buildCreateGroupParams(
      { ...depto3B, repeatDays: "30" },
      { id: 1n, now: NOW }
    );
    expect(result.ok && result.params.periodo).toBe(30n * 86_400n);
    expect(result.ok && result.params.modoExcedente).toBe(
      ModoExcedente.SaldoFavor
    );
  });

  it("one-time groups refund surplus (the program rejects other combinations)", () => {
    const result = buildCreateGroupParams(depto3B, { id: 1n, now: NOW });
    expect(result.ok && result.params.periodo).toBe(0n);
    expect(result.ok && result.params.modoExcedente).toBe(
      ModoExcedente.Reintegrar
    );
  });

  it("reports every invalid field at once", () => {
    const result = buildCreateGroupParams(
      {
        name: "",
        recipient: "not-an-address",
        dueInMinutes: "0",
        graceDays: "-1",
        repeatDays: "x",
        members: [
          { wallet: lucia.address, quota: "abc" },
          { wallet: lucia.address, quota: "10" },
        ],
      },
      { id: 1n, now: NOW }
    );
    expect(result).toEqual({
      ok: false,
      errors: {
        name: "Name is required.",
        recipient: "Enter a valid Solana address.",
        dueInMinutes: "Due date must be in the future.",
        graceDays: "Grace days must be a whole number from 0.",
        repeatDays: "Repeat must be a whole number of days.",
        "members.0.quota": "Enter an amount in USDC.",
        "members.1.wallet": "This wallet is already a member.",
      },
    });
  });

  it("limits names to 32 bytes and groups to 10 members", () => {
    const eleven = Array.from({ length: 11 }, () => ({
      wallet: lucia.address,
      quota: "1",
    }));
    const result = buildCreateGroupParams(
      { ...depto3B, name: "x".repeat(33), members: eleven },
      { id: 1n, now: NOW }
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.name).toBe("Name must be 32 bytes or less.");
      expect(result.errors.members).toBe("A group has at most 10 members.");
    }
  });

  it("requires at least one member and quotas above zero", () => {
    const empty = buildCreateGroupParams(
      { ...depto3B, members: [] },
      { id: 1n, now: NOW }
    );
    expect(!empty.ok && empty.errors.members).toBe("Add at least one member.");
    const zero = buildCreateGroupParams(
      { ...depto3B, members: [{ wallet: lucia.address, quota: "0" }] },
      { id: 1n, now: NOW }
    );
    expect(!zero.ok && zero.errors["members.0.quota"]).toBe(
      "Quota must be above 0."
    );
  });
});
