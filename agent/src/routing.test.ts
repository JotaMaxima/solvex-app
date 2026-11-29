import { describe, expect, it } from "vitest";
import { catalogo, type CatalogoRutas, type Ruta } from "./catalog";
import { createMemoryDemandMap } from "./demand-map";
import { cotizar } from "./routing";

const ruta = (id: string, comisionBps: number, tiempoEstimadoMin: number, destinoMoneda = "ARS"): Ruta => ({
  id,
  origen: { riel: "sepa", moneda: "EUR" },
  destino: { riel: destinoMoneda === "USDC" ? "solana" : "cvu", moneda: destinoMoneda },
  pasos: [],
  comisionBps,
  tiempoEstimadoMin,
  liquidacionOnchain: destinoMoneda === "USDC",
});

const fixture: CatalogoRutas = {
  version: 1,
  simulado: true,
  nota: "test",
  rieles: [],
  // 1 unit of each currency in micro-USD.
  tasasUsd: { EUR: "1100000", ARS: "1000", USDC: "1000000" },
  rutas: [
    ruta("cara", 200, 10),
    ruta("barata-lenta", 50, 120),
    ruta("barata-rapida", 50, 30),
    ruta("media", 100, 20),
    ruta("a-usdc", 60, 15, "USDC"),
  ],
};

const EUR_A_ARS = { origen: { moneda: "EUR", riel: "sepa" as const }, destino: { moneda: "ARS", riel: "cvu" as const } };

describe("cotizar", () => {
  it("returns at most 3 routes sorted by cost, then by time", async () => {
    const resultado = await cotizar(fixture, { ...EUR_A_ARS, monto: 300_000_000n }, createMemoryDemandMap());

    expect(resultado.tipo).toBe("rutas");
    if (resultado.tipo !== "rutas") return;
    expect(resultado.opciones.map((o) => o.ruta.id)).toEqual(["barata-rapida", "barata-lenta", "media"]);
  });

  it("shows both parties the same numbers: cost, amount that arrives and time", async () => {
    const resultado = await cotizar(fixture, { ...EUR_A_ARS, monto: 300_000_000n }, createMemoryDemandMap());
    if (resultado.tipo !== "rutas") throw new Error("expected routes");

    // 300 EUR, 0.5% fee = 1.5 EUR; 298.5 EUR * 1.10 USD / 0.001 USD = 328,350 ARS
    expect(resultado.opciones[0]).toMatchObject({
      costo: 1_500_000n,
      llega: 328_350_000_000n,
      monedaLlega: "ARS",
      tiempoEstimadoMin: 30,
    });
  });

  it("rounds the fee up so the quote never understates the cost", async () => {
    const resultado = await cotizar(fixture, { ...EUR_A_ARS, monto: 1n }, createMemoryDemandMap());
    if (resultado.tipo !== "rutas") throw new Error("expected routes");
    expect(resultado.opciones[0].costo).toBe(1n);
  });

  it("offers 2 or 3 routes for the demo corridor in the simulated catalog", async () => {
    for (const destino of [{ moneda: "ARS", riel: "cvu" as const }, { moneda: "USDC", riel: "solana" as const }]) {
      const resultado = await cotizar(
        catalogo,
        { origen: EUR_A_ARS.origen, destino, monto: 300_000_000n },
        createMemoryDemandMap(),
      );
      if (resultado.tipo !== "rutas") throw new Error(`no route to ${destino.moneda}`);
      expect(resultado.opciones.length).toBeGreaterThanOrEqual(2);
      expect(resultado.opciones.length).toBeLessThanOrEqual(3);
      const costos = resultado.opciones.map((o) => o.costo);
      expect([...costos].sort((a, b) => Number(a - b))).toEqual(costos);
    }
  });

  it("records a corridor without routes in the demand map and offers alternatives", async () => {
    const mapa = createMemoryDemandMap();
    const pedido = { origen: { moneda: "EUR", riel: "sepa" as const }, destino: { moneda: "MXN", riel: "spei" as const }, monto: 1n };

    const resultado = await cotizar(fixture, pedido, mapa);
    await cotizar(fixture, pedido, mapa);

    expect(resultado).toEqual({
      tipo: "sin_ruta",
      corredor: { origen: "EUR/sepa", destino: "MXN/spei" },
      alternativas: [
        { tipo: "usdc_wallet", opciones: [expect.objectContaining({ ruta: expect.objectContaining({ id: "a-usdc" }) })] },
        { tipo: "dolares" },
        { tipo: "p2p_escrow" },
      ],
    });
    expect(await mapa.listar()).toEqual([{ corredor: { origen: "EUR/sepa", destino: "MXN/spei" }, pedidos: 2 }]);
  });

  it("does not record demand for corridors that have routes", async () => {
    const mapa = createMemoryDemandMap();
    await cotizar(fixture, { ...EUR_A_ARS, monto: 1n }, mapa);
    expect(await mapa.listar()).toEqual([]);
  });
});
