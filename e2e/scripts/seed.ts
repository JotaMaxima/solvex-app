// Seed for the 60 s demo: demo wallets, test EURC/USDC mints and funds.
//   npm run seed --prefix e2e                       # devnet (public endpoint)
//   SOLANA_RPC_URL=http://127.0.0.1:8899 npm run seed --prefix e2e   # local validator
// Idempotent: re-running reuses the wallets and mints and only tops up balances.
// Keypairs live in SOLVEX_DEMO_KEYS_DIR (default ~/.config/solvex/demo), never in the repo.
// Public output (addresses, mints, signatures): e2e/.seed/<cluster>.json (gitignored).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { airdropFactory, generateKeyPairSigner, lamports, type Address, type Instruction, type KeyPairSigner } from "@solana/kit";
import { getCreateAccountInstruction, getTransferSolInstruction } from "@solana-program/system";
import {
  fetchMaybeMint,
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstructionAsync,
  getInitializeMint2Instruction,
  getMintSize,
  getMintToInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";
import { cargarOCrearWallet, cluster, conectar, explorer } from "./kit";

const SOL = 1_000_000_000n;
const UNIDAD = 1_000_000n; // EURC and USDC use 6 decimals

const WALLETS = ["autoridad", "clienta", "lucia", "martin", "sofia", "propietario", "agente"] as const;
type Nombre = (typeof WALLETS)[number];

/** Token balances to reach per wallet (whole tokens). */
const SALDOS: { wallet: Nombre; mint: "EURC" | "USDC"; tokens: bigint }[] = [
  { wallet: "clienta", mint: "EURC", tokens: 1_000n },
  { wallet: "clienta", mint: "USDC", tokens: 1_000n },
  { wallet: "lucia", mint: "USDC", tokens: 50n },
  { wallet: "martin", mint: "USDC", tokens: 300n },
  { wallet: "sofia", mint: "USDC", tokens: 300n },
  { wallet: "propietario", mint: "USDC", tokens: 0n },
];

type Salida = {
  cluster: string;
  rpcUrl: string;
  wallets: Record<Nombre, Address>;
  mints: Partial<Record<"EURC" | "USDC", Address>>;
  firmas: { paso: string; signature: string; explorer: string }[];
};

const rpcUrl = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
const keysDir = process.env.SOLVEX_DEMO_KEYS_DIR ?? join(homedir(), ".config", "solvex", "demo");
const outPath = join(dirname(fileURLToPath(import.meta.url)), "..", ".seed", `${cluster(rpcUrl)}.json`);
const net = conectar(rpcUrl, process.env.SOLANA_WS_URL);

async function leerSalidaPrevia(): Promise<Partial<Salida>> {
  try {
    return JSON.parse(await readFile(outPath, "utf8"));
  } catch {
    return {};
  }
}

async function main() {
  const previa = await leerSalidaPrevia();
  const w = Object.fromEntries(
    await Promise.all(WALLETS.map(async (n) => [n, await cargarOCrearWallet(keysDir, n)] as const)),
  ) as Record<Nombre, KeyPairSigner>;
  const firmas: Salida["firmas"] = [];
  const anotar = (paso: string, signature: string) => {
    firmas.push({ paso, signature, explorer: explorer(signature, rpcUrl) });
    console.log(`${paso}: ${explorer(signature, rpcUrl)}`);
  };
  const autoridad = w.autoridad;

  // 1. SOL for the fee payer / mint authority.
  const { value: saldo } = await net.rpc.getBalance(autoridad.address).send();
  if (saldo < SOL) {
    const airdrop = airdropFactory(net as unknown as Parameters<typeof airdropFactory>[0]);
    try {
      anotar("airdrop autoridad", await airdrop({ recipientAddress: autoridad.address, lamports: lamports(2n * SOL), commitment: "confirmed" }));
    } catch (error) {
      console.error(
        `Airdrop failed (${(error as Error).message || "RPC refused it"}).\n` +
          `Fund the seed authority with at least 1 SOL and run the seed again:\n` +
          `  ${autoridad.address}\n` +
          `Options: https://faucet.solana.com (devnet), or \`solana transfer ${autoridad.address} 1 -u devnet\` from your own wallet.`,
      );
      process.exit(2);
    }
  }

  // 2. A little SOL for every demo wallet that signs transactions.
  const transferencias = [];
  for (const nombre of WALLETS.filter((n) => n !== "autoridad")) {
    const { value } = await net.rpc.getBalance(w[nombre].address).send();
    const objetivo = SOL / 20n;
    if (value < objetivo / 2n) {
      transferencias.push(getTransferSolInstruction({ source: autoridad, destination: w[nombre].address, amount: objetivo - value }));
    }
  }
  if (transferencias.length > 0) anotar("SOL para wallets demo", await net.enviar(autoridad, transferencias));

  // 3. Test mints (6 decimals), created once and reused.
  const mints: Salida["mints"] = {};
  for (const simbolo of ["EURC", "USDC"] as const) {
    const existente = previa.mints?.[simbolo];
    if (existente && (await fetchMaybeMint(net.rpc, existente)).exists) {
      mints[simbolo] = existente;
      continue;
    }
    const mint = await generateKeyPairSigner();
    const espacio = BigInt(getMintSize());
    const renta = await net.rpc.getMinimumBalanceForRentExemption(espacio).send();
    anotar(
      `mint ${simbolo} de prueba`,
      await net.enviar(autoridad, [
        getCreateAccountInstruction({ payer: autoridad, newAccount: mint, lamports: renta, space: espacio, programAddress: TOKEN_PROGRAM_ADDRESS }),
        getInitializeMint2Instruction({ mint: mint.address, decimals: 6, mintAuthority: autoridad.address }),
      ]),
    );
    mints[simbolo] = mint.address;
  }

  // 4. Token accounts and balances (top up only).
  for (const { wallet, mint: simbolo, tokens } of SALDOS) {
    const mint = mints[simbolo]!;
    const owner = w[wallet].address;
    const [ata] = await findAssociatedTokenPda({ owner, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS });
    const actual = await net.rpc
      .getTokenAccountBalance(ata)
      .send()
      .then((r) => BigInt(r.value.amount))
      .catch(() => null);
    const falta = tokens * UNIDAD - (actual ?? 0n);
    if (actual !== null && falta <= 0n) continue;
    const ixs: Instruction[] = [await getCreateAssociatedTokenIdempotentInstructionAsync({ payer: autoridad, owner, mint })];
    if (falta > 0n) ixs.push(getMintToInstruction({ mint, token: ata, mintAuthority: autoridad, amount: falta }));
    anotar(`${simbolo} para ${wallet}`, await net.enviar(autoridad, ixs));
  }

  const salida: Salida = {
    cluster: cluster(rpcUrl),
    rpcUrl: rpcUrl.replace(/api-key=[^&]+/, "api-key=***"),
    wallets: Object.fromEntries(WALLETS.map((n) => [n, w[n].address])) as Record<Nombre, Address>,
    mints,
    firmas: [...(previa.firmas ?? []), ...firmas],
  };
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, JSON.stringify(salida, null, 2));
  console.log(`\nSeed written to ${outPath} (${firmas.length} new transactions).`);
}

await main();
process.exit(0);
