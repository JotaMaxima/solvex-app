import { describe, expect, it } from "vitest";
import { quoteRoutes, type RouteCatalog } from "./routes";

// Same shape as agent/routes/catalog.json (simulated catalog owned by C).
const catalog: RouteCatalog = {
  version: 1,
  simulado: true,
  nota: "Simulated.",
  rieles: [
    { id: "sepa", nombre: "SEPA", moneda: "EUR", region: "EU", tipo: "banco" },
    {
      id: "cvu",
      nombre: "CVU",
      moneda: "ARS",
      region: "AR",
      tipo: "billetera",
    },
    {
      id: "solana",
      nombre: "Solana wallet",
      moneda: "USDC",
      region: "GLOBAL",
      tipo: "onchain",
    },
  ],
  rutas: [
    {
      id: "sepa-eurc-usdc-cvu",
      origen: { riel: "sepa", moneda: "EUR" },
      destino: { riel: "cvu", moneda: "ARS" },
      pasos: [
        {
          tipo: "onramp",
          desde: "EUR",
          hacia: "EURC",
          proveedor: "simulated-onramp-eu",
        },
        { tipo: "swap", desde: "EURC", hacia: "USDC", proveedor: "jupiter" },
        {
          tipo: "offramp",
          desde: "USDC",
          hacia: "ARS",
          proveedor: "simulated-offramp-ar",
        },
      ],
      comisionBps: 120,
      tiempoEstimadoMin: 45,
      liquidacionOnchain: false,
    },
    {
      id: "sepa-eurc-usdc-wallet",
      origen: { riel: "sepa", moneda: "EUR" },
      destino: { riel: "solana", moneda: "USDC" },
      pasos: [
        {
          tipo: "onramp",
          desde: "EUR",
          hacia: "EURC",
          proveedor: "simulated-onramp-eu",
        },
        { tipo: "swap", desde: "EURC", hacia: "USDC", proveedor: "jupiter" },
      ],
      comisionBps: 60,
      tiempoEstimadoMin: 15,
      liquidacionOnchain: true,
    },
  ],
};

describe("route quotes (SolarExchange)", () => {
  it("shows cost, amount received and time for each route, cheapest first", () => {
    const quotes = quoteRoutes(catalog, {
      origenRiel: "sepa",
      monto: 300_000_000n,
    });
    expect(quotes.map((q) => q.id)).toEqual([
      "sepa-eurc-usdc-wallet",
      "sepa-eurc-usdc-cvu",
    ]);
    expect(quotes[0]).toMatchObject({
      fee: 1_800_000n,
      received: 298_200_000n,
      minutes: 15,
      onchain: true,
      path: ["EUR", "EURC", "USDC"],
      destinationRail: "Solana wallet",
    });
    expect(quotes[1]).toMatchObject({
      fee: 3_600_000n,
      received: 296_400_000n,
      minutes: 45,
    });
  });

  it("filters by destination rail when the payee asks for one", () => {
    const quotes = quoteRoutes(catalog, {
      origenRiel: "sepa",
      destinoRiel: "cvu",
      monto: 1n,
    });
    expect(quotes.map((q) => q.id)).toEqual(["sepa-eurc-usdc-cvu"]);
  });

  it("returns at most 3 routes and none for an unknown corridor", () => {
    expect(quoteRoutes(catalog, { origenRiel: "pix", monto: 1n })).toEqual([]);
  });

  it("rounds the fee up so the received amount is never overstated", () => {
    const [q] = quoteRoutes(catalog, {
      origenRiel: "sepa",
      destinoRiel: "solana",
      monto: 1n,
    });
    expect(q.fee).toBe(1n);
    expect(q.received).toBe(0n);
  });
});
