import type { Notificacion, Notifier } from "./ports";

/**
 * Sends each reminder to an HTTP webhook (an email or push service). The
 * service maps the wallet to the member's contact; the cron never stores it.
 */
export function createWebhookNotifier(options: {
  url: string;
  fetch?: typeof globalThis.fetch;
}): Notifier {
  const doFetch = options.fetch ?? globalThis.fetch;
  return {
    async enviar(n: Notificacion) {
      const response = await doFetch(options.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tipo: "alerta_5_dias",
          boveda: n.boveda,
          nombre: n.nombre,
          destinatario: n.destinatario,
          faltante: n.faltante.toString(),
          vencimiento: n.vencimiento.toString(),
        }),
      });
      if (!response.ok) throw new Error(`Notification webhook answered ${response.status}`);
    },
  };
}

/** Local/dev notifier: prints the reminder instead of sending it. */
export function createConsoleNotifier(log: (line: string) => void = console.log): Notifier {
  return {
    async enviar(n) {
      log(`[alerta 5 dias] ${n.nombre} (${n.boveda}) -> ${n.destinatario}: faltan ${n.faltante} USDC base units`);
    },
  };
}
