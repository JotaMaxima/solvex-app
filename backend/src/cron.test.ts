import type { Address } from "@solana/kit";
import { describe, expect, it, vi } from "vitest";
import { createMemoryAlertLog } from "./alert-log";
import { runTick } from "./cron";
import type { Notificacion, Notifier } from "./ports";
import { createStoreBovedaSource } from "./sources/store-source";
import {
  createMockSolvexClient,
  createMockStore,
  EstadoBoveda,
  type Boveda,
  type MockSolvexStore,
  type SolvexClient,
} from "./solvex";
import { AHORA, DIA, WALLETS, bovedaFixture, miembro } from "./test-fixtures";

const CUOTA = 100_000_000n;
const VENCIDA = "BovVencida111111111111111111111111111111111" as Address;
const PROXIMA = "BovProxima111111111111111111111111111111111" as Address;

function escenario() {
  const store = createMockStore();
  store.bovedas.set(
    VENCIDA,
    bovedaFixture({
      miembros: [
        miembro(WALLETS.lucia, CUOTA, CUOTA),
        miembro(WALLETS.martin, CUOTA, CUOTA),
        miembro(WALLETS.sofia, CUOTA, 120_000_000n),
      ],
    }),
  );
  store.bovedas.set(
    PROXIMA,
    bovedaFixture({
      id: 2n,
      nombre: "Depto 4C",
      montoMeta: 2n * CUOTA,
      vencimiento: AHORA + 3n * DIA,
      miembros: [miembro(WALLETS.lucia, CUOTA, CUOTA), miembro(WALLETS.martin, CUOTA, 0n)],
    }),
  );
  return store;
}

function deps(store: MockSolvexStore, overrides: { client?: SolvexClient; notifier?: Notifier } = {}) {
  const enviadas: Notificacion[] = [];
  return {
    enviadas,
    deps: {
      source: createStoreBovedaSource(store),
      client: overrides.client ?? createMockSolvexClient({ signer: WALLETS.creador, store }),
      notifier: overrides.notifier ?? { enviar: async (n: Notificacion) => void enviadas.push(n) },
      alertLog: createMemoryAlertLog(),
      ahora: () => AHORA + 60n,
    },
  };
}

describe("runTick: liberar", () => {
  it("releases the due and complete vault and leaves the others alone", async () => {
    const store = escenario();
    const { deps: d } = deps(store);

    const reporte = await runTick(d);

    expect(reporte.liberadas).toEqual([{ boveda: VENCIDA, signature: expect.any(String) }]);
    expect(store.bovedas.get(VENCIDA)?.estado).toBe(EstadoBoveda.Liberada);
    expect(store.bovedas.get(PROXIMA)?.estado).toBe(EstadoBoveda.Activa);
    expect(reporte.errores).toEqual([]);
  });

  it("is idempotent: a second tick does not call liberar again", async () => {
    const store = escenario();
    const { deps: d } = deps(store);
    const liberar = vi.spyOn(d.client, "liberar");

    await runTick(d);
    const segundo = await runTick(d);

    expect(liberar).toHaveBeenCalledTimes(1);
    expect(segundo.liberadas).toEqual([]);
    expect(segundo.errores).toEqual([]);
  });

  it("treats a rejected liberar as done when someone else already released it", async () => {
    const store = escenario();
    const viejo: Boveda = structuredClone(store.bovedas.get(VENCIDA)!);
    store.bovedas.get(VENCIDA)!.estado = EstadoBoveda.Liberada; // UI button won the race
    const { deps: d } = deps(store);
    d.source = { listar: async () => [{ address: VENCIDA, data: viejo }] }; // stale snapshot

    const reporte = await runTick(d);

    expect(reporte.yaLiberadas).toEqual([VENCIDA]);
    expect(reporte.liberadas).toEqual([]);
    expect(reporte.errores).toEqual([]);
  });

  it("reports a failed liberar and keeps processing the other vaults", async () => {
    const store = escenario();
    const otra = "BovOtra11111111111111111111111111111111111" as Address;
    store.bovedas.set(otra, structuredClone(store.bovedas.get(VENCIDA)!));
    const real = createMockSolvexClient({ signer: WALLETS.creador, store });
    const client: SolvexClient = {
      ...real,
      liberar: async (p) => {
        if (p.boveda === VENCIDA) throw new Error("RPC timeout");
        return real.liberar(p);
      },
    };
    const { deps: d } = deps(store, { client });

    const reporte = await runTick(d);

    expect(reporte.errores).toEqual([{ boveda: VENCIDA, etapa: "liberar", mensaje: "RPC timeout" }]);
    expect(reporte.liberadas.map((l) => l.boveda)).toEqual([otra]);
  });
});

describe("runTick: 5-day reminder", () => {
  it("notifies the members who already paid, once per due date", async () => {
    const store = escenario();
    const { deps: d, enviadas } = deps(store);

    const primero = await runTick(d);
    const segundo = await runTick(d);

    expect(enviadas).toEqual([
      {
        boveda: PROXIMA,
        nombre: "Depto 4C",
        destinatario: WALLETS.lucia,
        faltante: 100_000_000n,
        vencimiento: AHORA + 3n * DIA,
      },
    ]);
    expect(primero.alertas).toEqual([{ boveda: PROXIMA, destinatarios: [WALLETS.lucia] }]);
    expect(segundo.alertas).toEqual([]);
  });

  it("retries the reminder on the next tick when the notifier fails", async () => {
    const store = escenario();
    const enviar = vi.fn().mockRejectedValueOnce(new Error("SMTP down")).mockResolvedValue(undefined);
    const { deps: d } = deps(store, { notifier: { enviar } });

    const primero = await runTick(d);
    const segundo = await runTick(d);

    expect(primero.errores).toEqual([{ boveda: PROXIMA, etapa: "alerta", mensaje: "SMTP down" }]);
    expect(segundo.alertas).toEqual([{ boveda: PROXIMA, destinatarios: [WALLETS.lucia] }]);
  });
});
