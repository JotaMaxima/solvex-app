// Railway cron entrypoint: one run, then exit. Schedule it in Railway; the UI
// button is the fallback. Settings come from the environment (see config.ts).
import { address, createKeyPairSignerFromBytes, createSolanaRpc, createSolanaRpcSubscriptions } from "@solana/kit";
import { createFileAlertLog, createMemoryAlertLog } from "./alert-log";
import { leerConfig } from "./config";
import { runTick, type TickDeps } from "./cron";
import { crearEstadoDemo } from "./demo-state";
import { createKitSender } from "./kit-sender";
import { createConsoleNotifier, createWebhookNotifier } from "./notifiers";
import { createKitSolvexClient, createMockSolvexClient } from "./solvex";
import { createRpcBovedaSource } from "./sources/rpc-source";
import { createStoreBovedaSource } from "./sources/store-source";
import { WALLETS } from "./test-fixtures";

const ahora = () => BigInt(Math.floor(Date.now() / 1000));

async function crearDeps(): Promise<TickDeps> {
  const config = leerConfig(process.env);

  if (config.modo === "mock") {
    const store = await crearEstadoDemo(ahora());
    return {
      source: createStoreBovedaSource(store),
      client: createMockSolvexClient({ signer: WALLETS.creador, store }),
      notifier: createConsoleNotifier(),
      alertLog: createMemoryAlertLog(),
      ahora,
    };
  }

  const rpc = createSolanaRpc(config.rpcUrl);
  const feePayer = await createKeyPairSignerFromBytes(config.secretKey);
  return {
    source: createRpcBovedaSource(rpc),
    client: createKitSolvexClient({
      rpc,
      signer: feePayer,
      mint: address(config.usdcMint),
      send: createKitSender({ rpc, rpcSubscriptions: createSolanaRpcSubscriptions(config.wsUrl), feePayer }),
    }),
    notifier: config.notifyWebhookUrl ? createWebhookNotifier({ url: config.notifyWebhookUrl }) : createConsoleNotifier(),
    alertLog: config.alertLogPath ? createFileAlertLog(config.alertLogPath) : createMemoryAlertLog(),
    ahora,
  };
}

const reporte = await runTick(await crearDeps());
console.log(JSON.stringify(reporte, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2));
process.exitCode = reporte.errores.length > 0 ? 1 : 0;
