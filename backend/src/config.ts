export type Config =
  | { modo: "mock" }
  | {
      modo: "devnet";
      /** Helius (or any) RPC endpoint; keep the API key in the env, never in the repo. */
      rpcUrl: string;
      wsUrl: string;
      /** Fee payer of the cron. `liberar` is permissionless, so it needs no other role. */
      secretKey: Uint8Array;
      usdcMint: string;
      notifyWebhookUrl?: string;
      alertLogPath?: string;
    };

type Env = Record<string, string | undefined>;

function leerSecretKey(raw: string | undefined): Uint8Array | null {
  try {
    const bytes = JSON.parse(raw ?? "");
    const valido = Array.isArray(bytes) && bytes.length === 64 && bytes.every((b) => Number.isInteger(b) && b >= 0 && b < 256);
    return valido ? new Uint8Array(bytes) : null;
  } catch {
    return null;
  }
}

/** Reads the cron settings. Errors name the variables, never their values. */
export function leerConfig(env: Env): Config {
  const modo = env.SOLVEX_MODE ?? "mock";
  if (modo === "mock") return { modo };
  if (modo !== "devnet") throw new Error('SOLVEX_MODE must be "mock" or "devnet"');

  const secretKey = leerSecretKey(env.CRON_SECRET_KEY);
  const faltan = [
    !env.SOLANA_RPC_URL && "SOLANA_RPC_URL",
    !secretKey && "CRON_SECRET_KEY (64-byte JSON array)",
    !env.USDC_MINT && "USDC_MINT",
  ].filter(Boolean);
  if (faltan.length > 0 || !secretKey || !env.SOLANA_RPC_URL || !env.USDC_MINT) {
    throw new Error(`Missing or invalid env: ${faltan.join(", ")}`);
  }

  return {
    modo,
    rpcUrl: env.SOLANA_RPC_URL,
    wsUrl: env.SOLANA_WS_URL ?? env.SOLANA_RPC_URL.replace(/^http/, "ws"),
    secretKey,
    usdcMint: env.USDC_MINT,
    ...(env.NOTIFY_WEBHOOK_URL && { notifyWebhookUrl: env.NOTIFY_WEBHOOK_URL }),
    ...(env.ALERT_LOG_PATH && { alertLogPath: env.ALERT_LOG_PATH }),
  };
}
