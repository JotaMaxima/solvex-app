import { generateKeyPairSync } from "node:crypto";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  appendTransactionMessageInstructions,
  assertIsTransactionWithBlockhashLifetime,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  getSignatureFromTransaction,
  pipe,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Instruction,
  type KeyPairSigner,
} from "@solana/kit";

export type Conexion = ReturnType<typeof conectar>;

export function conectar(rpcUrl: string, wsUrl = rpcUrl.replace(/^http/, "ws").replace(":8899", ":8900")) {
  const rpc = createSolanaRpc(rpcUrl);
  const rpcSubscriptions = createSolanaRpcSubscriptions(wsUrl);
  const sendAndConfirm = sendAndConfirmTransactionFactory({ rpc, rpcSubscriptions });

  async function enviar(
    feePayer: KeyPairSigner,
    instrucciones: Instruction[],
    opciones: { skipPreflight?: boolean } = {},
  ): Promise<string> {
    const { value: blockhash } = await rpc.getLatestBlockhash().send();
    const mensaje = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(feePayer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
      (m) => appendTransactionMessageInstructions(instrucciones, m),
    );
    const tx = await signTransactionMessageWithSigners(mensaje);
    assertIsTransactionWithBlockhashLifetime(tx);
    const signature = getSignatureFromTransaction(tx);
    try {
      await sendAndConfirm(tx, { commitment: "confirmed", skipPreflight: opciones.skipPreflight });
    } catch (error) {
      // With skipPreflight a rejected transaction still lands on-chain: keep its signature.
      throw Object.assign(error as Error, { signature });
    }
    return signature;
  }

  return { rpc, rpcSubscriptions, enviar };
}

/** Solana CLI keypair format: JSON array of 64 bytes (seed + public key). */
function nuevoKeypairBytes(): Uint8Array {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const d = Buffer.from(privateKey.export({ format: "jwk" }).d!, "base64url");
  const x = Buffer.from(publicKey.export({ format: "jwk" }).x!, "base64url");
  return new Uint8Array([...d, ...x]);
}

/** Loads `<dir>/<name>.json`, creating it (mode 600) on first use. Never inside the repo. */
export async function cargarOCrearWallet(dir: string, nombre: string): Promise<KeyPairSigner> {
  const path = join(dir, `${nombre}.json`);
  try {
    return await createKeyPairSignerFromBytes(new Uint8Array(JSON.parse(await readFile(path, "utf8"))));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const bytes = nuevoKeypairBytes();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(path, JSON.stringify([...bytes]), { mode: 0o600 });
  await chmod(path, 0o600);
  return createKeyPairSignerFromBytes(bytes);
}

export function cluster(rpcUrl: string): "devnet" | "localnet" | "custom" {
  if (rpcUrl.includes("devnet")) return "devnet";
  if (/localhost|127\.0\.0\.1/.test(rpcUrl)) return "localnet";
  return "custom";
}

export function explorer(signature: string, rpcUrl: string): string {
  const c = cluster(rpcUrl);
  const query = c === "devnet" ? "?cluster=devnet" : `?cluster=custom&customUrl=${encodeURIComponent(rpcUrl)}`;
  return `https://explorer.solana.com/tx/${signature}${query}`;
}
