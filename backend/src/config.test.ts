import { describe, expect, it } from "vitest";
import { leerConfig } from "./config";

const SECRET = JSON.stringify(Array.from({ length: 64 }, (_, i) => i));

describe("leerConfig", () => {
  it("defaults to the mock mode so the cron runs without devnet or keys", () => {
    expect(leerConfig({})).toEqual({ modo: "mock" });
  });

  it("reads the devnet settings from the environment", () => {
    const config = leerConfig({
      SOLVEX_MODE: "devnet",
      SOLANA_RPC_URL: "https://devnet.helius-rpc.com/?api-key=k",
      CRON_SECRET_KEY: SECRET,
      USDC_MINT: "Gh9ZwEmdLJ8DscKNTkTqPbNwLNNBjuSzaG9Vp2KGtKJr",
      NOTIFY_WEBHOOK_URL: "https://notify.example/alerts",
      ALERT_LOG_PATH: "/data/alerts.json",
    });

    expect(config).toEqual({
      modo: "devnet",
      rpcUrl: "https://devnet.helius-rpc.com/?api-key=k",
      wsUrl: "wss://devnet.helius-rpc.com/?api-key=k",
      secretKey: new Uint8Array(JSON.parse(SECRET)),
      usdcMint: "Gh9ZwEmdLJ8DscKNTkTqPbNwLNNBjuSzaG9Vp2KGtKJr",
      notifyWebhookUrl: "https://notify.example/alerts",
      alertLogPath: "/data/alerts.json",
    });
  });

  it("names every missing devnet variable without echoing any value", () => {
    expect(() => leerConfig({ SOLVEX_MODE: "devnet", CRON_SECRET_KEY: "[1,2]" })).toThrow(
      "Missing or invalid env: SOLANA_RPC_URL, CRON_SECRET_KEY (64-byte JSON array), USDC_MINT",
    );
  });

  it("rejects an unknown mode", () => {
    expect(() => leerConfig({ SOLVEX_MODE: "mainnet" })).toThrow('SOLVEX_MODE must be "mock" or "devnet"');
  });
});
