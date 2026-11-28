import type { Address } from "@solana/kit";
import type { AlertLog, BovedaSource, Notifier } from "./ports";
import { decidirAlerta, debeLiberar } from "./release-policy";
import { EstadoBoveda, type Boveda, type SolvexClient, type WithAddress } from "./solvex";

export type TickDeps = {
  source: BovedaSource;
  /** Any signer works: `liberar` can be called by anyone, the program checks the rule. */
  client: SolvexClient;
  notifier: Notifier;
  alertLog: AlertLog;
  /** Unix seconds. */
  ahora: () => bigint;
};

export type Reporte = {
  liberadas: { boveda: Address; signature: string }[];
  /** Already released by someone else (UI button, a previous run): nothing to do. */
  yaLiberadas: Address[];
  alertas: { boveda: Address; destinatarios: Address[] }[];
  errores: { boveda: Address; etapa: "liberar" | "alerta"; mensaje: string }[];
};

const mensaje = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * One cron run: calls `liberar` on due and complete vaults and sends the 5-day
 * reminder. Safe to run any number of times and concurrently with the UI
 * button: a vault already released is skipped, and a rejected `liberar` is
 * double-checked against the on-chain state before being reported as an error.
 * One failing vault never stops the others.
 */
export async function runTick(deps: TickDeps): Promise<Reporte> {
  const reporte: Reporte = { liberadas: [], yaLiberadas: [], alertas: [], errores: [] };
  const ahora = deps.ahora();

  for (const boveda of await deps.source.listar()) {
    if (debeLiberar(boveda.data, ahora)) await liberar(deps, boveda.address, reporte);
    await alertar(deps, boveda, ahora, reporte);
  }
  return reporte;
}

async function liberar(deps: TickDeps, boveda: Address, reporte: Reporte) {
  try {
    const { signature } = await deps.client.liberar({ boveda });
    reporte.liberadas.push({ boveda, signature });
  } catch (error) {
    const actual = await deps.client.getBoveda(boveda).catch(() => null);
    if (actual?.data.estado === EstadoBoveda.Liberada) reporte.yaLiberadas.push(boveda);
    else reporte.errores.push({ boveda, etapa: "liberar", mensaje: mensaje(error) });
  }
}

async function alertar(deps: TickDeps, { address, data }: WithAddress<Boveda>, ahora: bigint, reporte: Reporte) {
  const decision = decidirAlerta(data, ahora);
  if (!decision.enviar) return;
  const clave = `${address}:${decision.vencimiento}`;
  try {
    if (await deps.alertLog.yaEnviada(clave)) return;
    for (const destinatario of decision.destinatarios) {
      await deps.notifier.enviar({
        boveda: address,
        nombre: data.nombre,
        destinatario,
        faltante: decision.faltante,
        vencimiento: decision.vencimiento,
      });
    }
    await deps.alertLog.registrar(clave);
    reporte.alertas.push({ boveda: address, destinatarios: decision.destinatarios });
  } catch (error) {
    reporte.errores.push({ boveda: address, etapa: "alerta", mensaje: mensaje(error) });
  }
}
