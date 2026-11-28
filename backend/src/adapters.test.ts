import { getBase58Decoder, getBase64Decoder, type Address, type GetProgramAccountsApi, type Rpc } from "@solana/kit";
import { describe, expect, it, vi } from "vitest";
import { createWebhookNotifier } from "./notifiers";
import { BOVEDA_DISCRIMINATOR, getBovedaEncoder, SOLVEX_PROGRAM_ADDRESS } from "./solvex";
import { createRpcBovedaSource } from "./sources/rpc-source";
import { AHORA, WALLETS, bovedaFixture } from "./test-fixtures";

const BOVEDA = "BovRpc1111111111111111111111111111111111111" as Address;

describe("createRpcBovedaSource", () => {
  it("lists every Boveda account of the program, filtered by discriminator and decoded with Codama", async () => {
    const fixture = bovedaFixture();
    const data = getBase64Decoder().decode(getBovedaEncoder().encode(fixture));
    const getProgramAccounts = vi.fn(() => ({
      send: async () => [{ pubkey: BOVEDA, account: { data: [data, "base64"] } }],
    }));
    const rpc = { getProgramAccounts } as unknown as Rpc<GetProgramAccountsApi>;

    const bovedas = await createRpcBovedaSource(rpc).listar();

    expect(getProgramAccounts).toHaveBeenCalledWith(SOLVEX_PROGRAM_ADDRESS, {
      encoding: "base64",
      filters: [
        {
          memcmp: {
            offset: 0n,
            bytes: getBase58Decoder().decode(BOVEDA_DISCRIMINATOR),
            encoding: "base58",
          },
        },
      ],
    });
    expect(bovedas).toHaveLength(1);
    expect(bovedas[0].address).toBe(BOVEDA);
    expect(bovedas[0].data.nombre).toBe("Depto 3B");
    expect(bovedas[0].data.miembros).toEqual(fixture.miembros);
  });
});

describe("createWebhookNotifier", () => {
  const notificacion = {
    boveda: BOVEDA,
    nombre: "Depto 3B",
    destinatario: WALLETS.lucia,
    faltante: 60_000_000n,
    vencimiento: AHORA,
  };

  it("posts the reminder as JSON (amounts as strings) to the webhook", async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 202 }));

    await createWebhookNotifier({ url: "https://notify.example/alerts", fetch }).enviar(notificacion);

    expect(fetch).toHaveBeenCalledWith("https://notify.example/alerts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        tipo: "alerta_5_dias",
        boveda: BOVEDA,
        nombre: "Depto 3B",
        destinatario: WALLETS.lucia,
        faltante: "60000000",
        vencimiento: AHORA.toString(),
      }),
    });
  });

  it("fails when the webhook does not accept the reminder", async () => {
    const fetch = vi.fn(async () => new Response("nope", { status: 500 }));
    const notifier = createWebhookNotifier({ url: "https://notify.example/alerts", fetch });

    await expect(notifier.enviar(notificacion)).rejects.toThrow("Notification webhook answered 500");
  });
});
