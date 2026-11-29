import type Anthropic from "@anthropic-ai/sdk";
import { isAddress, type Address } from "@solana/kit";
import type { AgentChain } from "./agent-chain";
import type { CatalogoRutas, RielId } from "./catalog";
import type { MapaDemanda } from "./demand-map";
import { cotizar } from "./routing";
import { codigoDeError } from "./simulated-program";

export type Ejecucion =
  | { rutaId: string; destino: Address; estado: "registrada"; signature: string }
  | { rutaId: string; destino: Address; estado: "rechazada"; codigo: number | null };

export type ResultadoHerramienta = { content: string; is_error?: true; ejecucion?: Ejecucion };

export type Herramientas = {
  definiciones: Anthropic.Beta.BetaTool[];
  ejecutar(nombre: string, input: unknown): Promise<ResultadoHerramienta>;
};

const json = (value: unknown) => JSON.stringify(value, (_, v) => (typeof v === "bigint" ? v.toString() : v));
const error = (content: string): ResultadoHerramienta => ({ content, is_error: true });
const texto = (input: unknown, campo: string) => {
  const valor = (input as Record<string, unknown> | null)?.[campo];
  return typeof valor === "string" ? valor : null;
};

/**
 * The agent's whole tool surface: one read-only quote tool and `ejecutar_ruta`.
 * Inputs from the model are validated here; whether a destination is allowed
 * is decided by the program (Politica), not by the agent.
 */
export function crearHerramientas(deps: {
  chain: AgentChain;
  catalogo: CatalogoRutas;
  mapaDemanda: MapaDemanda;
}): Herramientas {
  const rieles = deps.catalogo.rieles.map((r) => r.id);
  const rutas = new Set(deps.catalogo.rutas.map((r) => r.id));

  const definiciones: Anthropic.Beta.BetaTool[] = [
    {
      name: "cotizar_rutas",
      description:
        "Quote up to 3 payment routes for a corridor, cheapest first, with cost, amount that arrives and time. " +
        "If there is no route, returns alternatives and records the corridor in the demand map. Read-only.",
      strict: true,
      input_schema: {
        type: "object",
        additionalProperties: false,
        required: ["origen_moneda", "origen_riel", "destino_moneda", "destino_riel", "monto"],
        properties: {
          origen_moneda: { type: "string", description: "Currency the payer has, e.g. EUR" },
          origen_riel: { type: "string", enum: rieles },
          destino_moneda: { type: "string", description: "Currency the payee wants, e.g. ARS or USDC" },
          destino_riel: { type: "string", enum: rieles },
          monto: { type: "string", description: "Amount in base units of the origin currency (6 decimals), digits only" },
        },
      },
    },
    {
      name: "ejecutar_ruta",
      description:
        "Record the chosen route in an accepted Acuerdo. It does not move funds. The program only accepts a " +
        "destination listed in the payee's Politica and an amount within its limit.",
      strict: true,
      input_schema: {
        type: "object",
        additionalProperties: false,
        required: ["acuerdo", "ruta_id", "destino"],
        properties: {
          acuerdo: { type: "string", description: "Acuerdo account address" },
          ruta_id: { type: "string", description: "Route id returned by cotizar_rutas" },
          destino: { type: "string", description: "Destination wallet (the payee's)" },
        },
      },
    },
  ];

  async function cotizarRutas(input: unknown): Promise<ResultadoHerramienta> {
    const [om, or, dm, dr, monto] = ["origen_moneda", "origen_riel", "destino_moneda", "destino_riel", "monto"].map((c) =>
      texto(input, c),
    );
    if (!om || !dm || !monto || !/^\d+$/.test(monto)) return error("Invalid input: currencies and a digits-only monto are required");
    const riel = (r: string | null) => (r && rieles.includes(r as RielId) ? (r as RielId) : undefined);
    const resultado = await cotizar(
      deps.catalogo,
      { origen: { moneda: om, riel: riel(or) }, destino: { moneda: dm, riel: riel(dr) }, monto: BigInt(monto) },
      deps.mapaDemanda,
    );
    return { content: json(resultado) };
  }

  async function ejecutarRuta(input: unknown): Promise<ResultadoHerramienta> {
    const [acuerdo, rutaId, destino] = ["acuerdo", "ruta_id", "destino"].map((c) => texto(input, c));
    if (!acuerdo || !isAddress(acuerdo) || !destino || !isAddress(destino)) return error("Invalid input: acuerdo and destino must be addresses");
    if (!rutaId || !rutas.has(rutaId)) return error(`Unknown route: ${rutaId}`);
    try {
      const { signature } = await deps.chain.ejecutarRuta({ acuerdo, rutaId, destino });
      const ejecucion: Ejecucion = { rutaId, destino, estado: "registrada", signature };
      return { content: json({ registrada: true, signature }), ejecucion };
    } catch (e) {
      const codigo = codigoDeError(e);
      const mensaje = e instanceof Error ? e.message : String(e);
      return { ...error(json({ rechazada: true, codigo, mensaje })), ejecucion: { rutaId, destino, estado: "rechazada", codigo } };
    }
  }

  return {
    definiciones,
    async ejecutar(nombre, input) {
      if (nombre === "cotizar_rutas") return cotizarRutas(input);
      if (nombre === "ejecutar_ruta") return ejecutarRuta(input);
      return error(`Unknown tool: ${nombre}`);
    },
  };
}
