// Helpers for the localnet integration tests: wallets, a test USDC mint, ATAs and
// error mapping. Raw SPL Token / System instructions keep the dependency list
// untouched (no @solana-program/token in this repo).
import {
  AccountRole,
  createSolanaRpc,
  generateKeyPairSigner,
  getAddressEncoder,
  getU64Encoder,
  lamports,
  type Address,
  type Instruction,
  type KeyPairSigner,
  type Rpc,
  type SolanaRpcApi,
} from "@solana/kit";
import { createLocalClient } from "@solana/kit-client-rpc";
import { createKitSolvexClient } from "../../lib/solvex/kit-client";
import {
  ASSOCIATED_TOKEN_PROGRAM_ADDRESS,
  TOKEN_PROGRAM_ADDRESS,
  findAtaAddress,
} from "../../lib/solvex/pdas";
import type { SolvexClient } from "../../lib/solvex/types";

const SYSTEM_PROGRAM = "11111111111111111111111111111111" as Address;
const addr = getAddressEncoder();
const u64 = getU64Encoder();

export const USDC = 1_000_000n;
export const usdc = (n: number | bigint) => BigInt(n) * USDC;

export type Localnet = {
  url: string;
  rpc: Rpc<SolanaRpcApi>;
  mint: Address;
  mintAuthority: KeyPairSigner;
};

export type Wallet = {
  signer: KeyPairSigner;
  address: Address;
  /** Real adapter acting as this wallet. */
  client: SolvexClient;
  /** Sends raw instructions paid by this wallet (same path the app uses). */
  send: (instructions: Instruction[]) => Promise<string>;
};

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function makeSend(url: string, payer: KeyPairSigner) {
  // Same planner/executor as `createClient` in app/lib/solvex/provider.tsx; the local
  // variant also maps the RPC port to the validator WebSocket port (rpc + 1).
  const txClient = createLocalClient({ url, payer });
  return async (instructions: Instruction[]) =>
    (await (await txClient).sendTransaction(instructions)).context.signature;
}

export async function airdrop(rpc: Rpc<SolanaRpcApi>, to: Address, sol = 5n) {
  await rpc.requestAirdrop(to, lamports(sol * 1_000_000_000n)).send();
  for (let i = 0; i < 60; i++) {
    const { value } = await rpc.getBalance(to).send();
    if (value > 0n) return;
    await sleep(250);
  }
  throw new Error(`Airdrop to ${to} did not land`);
}

function createAccountIx(payer: KeyPairSigner, account: KeyPairSigner, lamportsAmount: bigint, space: bigint, owner: Address): Instruction {
  const data = new Uint8Array(4 + 8 + 8 + 32);
  const view = new DataView(data.buffer);
  view.setUint32(0, 0, true);
  view.setBigUint64(4, lamportsAmount, true);
  view.setBigUint64(12, space, true);
  data.set(addr.encode(owner), 20);
  return {
    programAddress: SYSTEM_PROGRAM,
    accounts: [
      { address: payer.address, role: AccountRole.WRITABLE_SIGNER, signer: payer } as never,
      { address: account.address, role: AccountRole.WRITABLE_SIGNER, signer: account } as never,
    ],
    data,
  };
}

/** Connects to the validator and creates a fresh 6-decimal test USDC mint. */
export async function setupLocalnet(url: string, existingMint?: Address): Promise<Localnet> {
  const rpc = createSolanaRpc(url);
  const mintAuthority = await generateKeyPairSigner();
  await airdrop(rpc, mintAuthority.address, 10n);
  if (existingMint) return { url, rpc, mint: existingMint, mintAuthority };

  const mint = await generateKeyPairSigner();
  const rent = await rpc.getMinimumBalanceForRentExemption(82n).send();
  // InitializeMint2: tag 20, decimals, mint authority, no freeze authority.
  const init = new Uint8Array(1 + 1 + 32 + 1);
  init[0] = 20;
  init[1] = 6;
  init.set(addr.encode(mintAuthority.address), 2);
  init[34] = 0;
  await makeSend(url, mintAuthority)([
    createAccountIx(mintAuthority, mint, rent, 82n, TOKEN_PROGRAM_ADDRESS),
    {
      programAddress: TOKEN_PROGRAM_ADDRESS,
      accounts: [{ address: mint.address, role: AccountRole.WRITABLE }],
      data: init,
    },
  ]);
  return { url, rpc, mint: mint.address, mintAuthority };
}

/** Creates (idempotent) the ATA of `owner`, paid by `payer`. */
export async function createAtaIx(payer: KeyPairSigner, owner: Address, mint: Address): Promise<Instruction> {
  return {
    programAddress: ASSOCIATED_TOKEN_PROGRAM_ADDRESS,
    accounts: [
      { address: payer.address, role: AccountRole.WRITABLE_SIGNER, signer: payer } as never,
      { address: await findAtaAddress(owner, mint), role: AccountRole.WRITABLE },
      { address: owner, role: AccountRole.READONLY },
      { address: mint, role: AccountRole.READONLY },
      { address: SYSTEM_PROGRAM, role: AccountRole.READONLY },
      { address: TOKEN_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    data: new Uint8Array([1]),
  };
}

/** New funded wallet (SOL) with its USDC ATA and `usdcAmount` base units of test USDC. */
export async function newWallet(net: Localnet, usdcAmount = 0n): Promise<Wallet> {
  const signer = await generateKeyPairSigner();
  await airdrop(net.rpc, signer.address);
  const send = makeSend(net.url, signer);
  await send([await createAtaIx(signer, signer.address, net.mint)]);
  if (usdcAmount > 0n) await mintTo(net, signer.address, usdcAmount);
  const client = createKitSolvexClient({ rpc: net.rpc as never, signer, mint: net.mint, send });
  return { signer, address: signer.address, client, send };
}

export async function mintTo(net: Localnet, owner: Address, amount: bigint) {
  const ata = await findAtaAddress(owner, net.mint);
  const data = new Uint8Array(9);
  data[0] = 7;
  data.set(u64.encode(amount), 1);
  await makeSend(net.url, net.mintAuthority)([
    {
      programAddress: TOKEN_PROGRAM_ADDRESS,
      accounts: [
        { address: net.mint, role: AccountRole.WRITABLE },
        { address: ata, role: AccountRole.WRITABLE },
        { address: net.mintAuthority.address, role: AccountRole.READONLY_SIGNER, signer: net.mintAuthority } as never,
      ],
      data,
    },
  ]);
}

/** USDC balance (base units) of the ATA of `owner`; 0 when it does not exist. */
export async function balanceOf(net: Localnet, owner: Address): Promise<bigint> {
  try {
    const ata = await findAtaAddress(owner, net.mint);
    const { value } = await net.rpc.getTokenAccountBalance(ata).send();
    return BigInt(value.amount);
  } catch {
    return 0n;
  }
}

export const nowSeconds = () => BigInt(Math.floor(Date.now() / 1000));

/** Waits until the cluster clock (block time) reaches `unixSeconds`. */
export async function waitForChainTime(net: Localnet, unixSeconds: bigint) {
  for (let i = 0; i < 240; i++) {
    const slot = await net.rpc.getSlot().send();
    const t = await net.rpc.getBlockTime(slot).send();
    if (BigInt(t) >= unixSeconds) return;
    await sleep(500);
  }
  throw new Error("Cluster clock did not reach the target time");
}

/** Custom program error code (Solvex 6000+, Anchor 2000+) found anywhere in the cause chain. */
export function customErrorCode(error: unknown): number | undefined {
  let current: unknown = error;
  for (let depth = 0; current && depth < 8; depth++) {
    const ctx = (current as { context?: { code?: unknown; index?: unknown } }).context;
    if (ctx && typeof ctx.code === "number" && ctx.index !== undefined) return ctx.code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

/** Asserts that `promise` rejects with the given custom program error code. */
export async function expectProgramError(promise: Promise<unknown>, code: number): Promise<void> {
  try {
    await promise;
  } catch (error) {
    const got = customErrorCode(error);
    if (got !== code) {
      throw new Error(`Expected program error ${code}, got ${got ?? "none"}: ${String(error)}`, { cause: error });
    }
    return;
  }
  throw new Error(`Expected program error ${code}, but the call succeeded`);
}
