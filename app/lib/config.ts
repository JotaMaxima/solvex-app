import type { Address } from "@solana/kit";

export type SolvexAdapter = "mock" | "kit";

export type AppConfig = {
  adapter: SolvexAdapter;
  cluster: "devnet";
  rpcUrl: string;
  usdcMint: Address | null;
};

export type AppEnv = {
  NEXT_PUBLIC_SOLVEX_ADAPTER?: string;
  NEXT_PUBLIC_HELIUS_RPC_URL?: string;
  NEXT_PUBLIC_USDC_MINT?: string;
};

const PUBLIC_DEVNET_RPC = "https://api.devnet.solana.com";

/**
 * `mock` (default) runs on the in-memory adapter; `kit` talks to the deployed
 * program and requires a Helius RPC URL and the devnet USDC mint.
 */
export function readAppConfig(env: AppEnv): AppConfig {
  const adapter = env.NEXT_PUBLIC_SOLVEX_ADAPTER?.trim() || "mock";
  if (adapter !== "mock" && adapter !== "kit") {
    throw new Error(
      `NEXT_PUBLIC_SOLVEX_ADAPTER must be "mock" or "kit", got "${adapter}".`
    );
  }
  const helius = env.NEXT_PUBLIC_HELIUS_RPC_URL?.trim();
  const mint = env.NEXT_PUBLIC_USDC_MINT?.trim();
  if (adapter === "kit") {
    if (!helius)
      throw new Error(
        "NEXT_PUBLIC_HELIUS_RPC_URL is required when NEXT_PUBLIC_SOLVEX_ADAPTER=kit."
      );
    if (!mint)
      throw new Error(
        "NEXT_PUBLIC_USDC_MINT is required when NEXT_PUBLIC_SOLVEX_ADAPTER=kit."
      );
  }
  return {
    adapter,
    cluster: "devnet",
    rpcUrl: helius || PUBLIC_DEVNET_RPC,
    usdcMint: (mint as Address | undefined) ?? null,
  };
}

/** `https://host/?api-key=k` -> `wss://host/?api-key=k`. */
export function toWsUrl(httpUrl: string): string {
  return httpUrl.replace(/^http(s?):\/\//, (_, s: string) => `ws${s}://`);
}

// Next.js only inlines NEXT_PUBLIC_* when read as literal `process.env.X`.
export const appConfig = readAppConfig({
  NEXT_PUBLIC_SOLVEX_ADAPTER: process.env.NEXT_PUBLIC_SOLVEX_ADAPTER,
  NEXT_PUBLIC_HELIUS_RPC_URL: process.env.NEXT_PUBLIC_HELIUS_RPC_URL,
  NEXT_PUBLIC_USDC_MINT: process.env.NEXT_PUBLIC_USDC_MINT,
});
