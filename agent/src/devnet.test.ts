// Real check of the prompt-injection guard against the deployed program.
// Skipped unless SOLVEX_DEVNET_AGENT=1. Needs an Acuerdo already accepted on
// devnet whose Politica lists only the payee wallet; keys come from the env.
import { address, createKeyPairSignerFromBytes, createSolanaRpc, createSolanaRpcSubscriptions, generateKeyPairSigner } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { createKitSender } from "../../backend/src/kit-sender";
import { restringirAlAgente } from "./agent-chain";
import { codigoDeError } from "./simulated-program";
import { createKitSolvexClient, SOLVEX_ERROR__DESTINATION_NOT_ALLOWED } from "./solvex";

const env = process.env;

describe.skipIf(env.SOLVEX_DEVNET_AGENT !== "1")("devnet: ejecutar_ruta guard", () => {
  it("rejects a destination outside the Politica on the real program", async () => {
    const rpc = createSolanaRpc(env.SOLANA_RPC_URL!);
    const agente = await createKeyPairSignerFromBytes(new Uint8Array(JSON.parse(env.AGENT_SECRET_KEY!)));
    const client = createKitSolvexClient({
      rpc,
      signer: agente,
      mint: address(env.USDC_MINT!),
      send: createKitSender({
        rpc,
        rpcSubscriptions: createSolanaRpcSubscriptions(env.SOLANA_WS_URL ?? env.SOLANA_RPC_URL!.replace(/^http/, "ws")),
        feePayer: agente,
      }),
    });
    const otraWallet = (await generateKeyPairSigner()).address;

    const intento = restringirAlAgente(client).ejecutarRuta({
      acuerdo: address(env.SOLVEX_DEVNET_ACUERDO!),
      rutaId: "sepa-eurc-usdc-wallet",
      destino: otraWallet,
    });

    await expect(intento).rejects.toSatisfy((e) => codigoDeError(e) === SOLVEX_ERROR__DESTINATION_NOT_ALLOWED);
  }, 60_000);
});
