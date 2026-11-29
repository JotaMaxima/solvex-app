import { describe, expect, it } from "vitest";
import { readAppConfig, toWsUrl } from "./config";

const MINT = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";

describe("app config from environment", () => {
  it("defaults to the in-memory mock adapter on devnet", () => {
    const config = readAppConfig({});
    expect(config.adapter).toBe("mock");
    expect(config.cluster).toBe("devnet");
  });

  it("uses the Helius RPC URL when provided", () => {
    const config = readAppConfig({
      NEXT_PUBLIC_HELIUS_RPC_URL: "https://devnet.helius-rpc.com/?api-key=k",
    });
    expect(config.rpcUrl).toBe("https://devnet.helius-rpc.com/?api-key=k");
  });

  it("falls back to the public devnet endpoint without Helius", () => {
    expect(readAppConfig({}).rpcUrl).toBe("https://api.devnet.solana.com");
  });

  it("switches to the real adapter with NEXT_PUBLIC_SOLVEX_ADAPTER=kit", () => {
    const config = readAppConfig({
      NEXT_PUBLIC_SOLVEX_ADAPTER: "kit",
      NEXT_PUBLIC_HELIUS_RPC_URL: "https://devnet.helius-rpc.com/?api-key=k",
      NEXT_PUBLIC_USDC_MINT: MINT,
    });
    expect(config.adapter).toBe("kit");
    expect(config.usdcMint).toBe(MINT);
  });

  it("refuses the real adapter without Helius RPC or USDC mint", () => {
    expect(() =>
      readAppConfig({
        NEXT_PUBLIC_SOLVEX_ADAPTER: "kit",
        NEXT_PUBLIC_USDC_MINT: MINT,
      })
    ).toThrow("NEXT_PUBLIC_HELIUS_RPC_URL");
    expect(() =>
      readAppConfig({
        NEXT_PUBLIC_SOLVEX_ADAPTER: "kit",
        NEXT_PUBLIC_HELIUS_RPC_URL: "https://devnet.helius-rpc.com/?api-key=k",
      })
    ).toThrow("NEXT_PUBLIC_USDC_MINT");
  });

  it("rejects an unknown adapter name", () => {
    expect(() =>
      readAppConfig({ NEXT_PUBLIC_SOLVEX_ADAPTER: "legacy" })
    ).toThrow("NEXT_PUBLIC_SOLVEX_ADAPTER");
  });
});

describe("RPC websocket URL", () => {
  it("derives the websocket URL from the HTTP RPC URL, keeping the API key", () => {
    expect(toWsUrl("https://devnet.helius-rpc.com/?api-key=k")).toBe(
      "wss://devnet.helius-rpc.com/?api-key=k"
    );
    expect(toWsUrl("http://localhost:8899")).toBe("ws://localhost:8899");
  });
});
