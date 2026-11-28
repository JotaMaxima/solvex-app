import { describe, expect, it } from "vitest";
import { catalogo } from "./catalog";
import { MAX_RUTA_ID_LEN } from "./solvex";

describe("route catalog", () => {
  it("covers the SEPA, Pix, SPEI and CVU rails", () => {
    const rieles = catalogo.rieles.map((r) => r.id);
    expect(rieles).toEqual(expect.arrayContaining(["sepa", "pix", "spei", "cvu"]));
  });

  it("only references known rails", () => {
    const known = new Set(catalogo.rieles.map((r) => r.id));
    for (const ruta of catalogo.rutas) {
      expect(known.has(ruta.origen.riel), ruta.id).toBe(true);
      expect(known.has(ruta.destino.riel), ruta.id).toBe(true);
    }
  });

  it("uses route ids that fit Acuerdo.ruta_id on-chain", () => {
    const ids = catalogo.rutas.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(new TextEncoder().encode(id).length).toBeLessThanOrEqual(Number(MAX_RUTA_ID_LEN));
    }
  });
});
