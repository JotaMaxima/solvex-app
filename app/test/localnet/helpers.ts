// Helpers for the integration tests (local validator or devnet): wallets, a test USDC
// mint, ATAs and error mapping. On devnet, airdrops are rate-limited, so wallets are
// funded by transfer from SOLVEX_FUNDER_KEYPAIR. Raw SPL Token / System instructions keep the dependency list
// untouched (no @solana-program/token in this repo).
import { readFileSync } from "node:fs";
import {
  AccountRole,
  appendTransactionMessageInstructions,
  createKeyPairSignerFromBytes,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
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
  /** Pays SOL to new wallets instead of airdrops (devnet). */
  funder?: KeyPairSigner;
};

const isLocal = (url: string) => /127\.0\.0\.1|localhost/.test(url);

/** Loads the keypair at SOLVEX_FUNDER_KEYPAIR (a Solana CLI JSON file), if set. */
export async function loadFunder(): Promise<KeyPairSigner | undefined> {
  const path = process.env.SOLVEX_FUNDER_KEYPAIR;
  if (!path) return undefined;
  const bytes = Uint8Array.from(
    JSON.parse(readFileSync(path, "utf8")) as number[]
  );
  return createKeyPairSignerFromBytes(bytes);
}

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
  // Local validator: same planner/executor as the app (`createClient` in
  // app/lib/solvex/provider.tsx), with the WebSocket on rpc port + 1.
  if (isLocal(url)) {
    const txClient = createLocalClient({ url, payer });
    return async (instructions: Instruction[]) =>
      (await (await txClient).sendTransaction(instructions)).context.signature;
  }
  // Remote (devnet): send with preflight and confirm by polling over HTTP. Under
  // Node 26 the WebSocket confirmations of `createClient` against a remote RPC
  // blocked the event loop and grew memory until the process was killed.
  return sendAndPoll(createSolanaRpc(url), payer);
}

function sendAndPoll(rpc: Rpc<SolanaRpcApi>, payer: KeyPairSigner) {
  return async (instructions: Instruction[]) => {
    const { value: blockhash } = await rpc
      .getLatestBlockhash({ commitment: "confirmed" })
      .send();
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(payer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
      (m) => appendTransactionMessageInstructions(instructions, m)
    );
    const tx = await signTransactionMessageWithSigners(message);
    const signature = getSignatureFromTransaction(tx);
    await rpc
      .sendTransaction(getBase64EncodedWireTransaction(tx), {
        encoding: "base64",
        preflightCommitment: "confirmed",
      })
      .send();
    for (let i = 0; i < 120; i++) {
      const { value } = await rpc.getSignatureStatuses([signature]).send();
      const status = value[0];
      if (status?.err)
        throw new Error(
          `Transaction ${signature} failed: ${JSON.stringify(status.err)}`
        );
      if (
        status?.confirmationStatus === "confirmed" ||
        status?.confirmationStatus === "finalized"
      ) {
        return signature;
      }
      await sleep(500);
    }
    throw new Error(`Transaction ${signature} was not confirmed in time`);
  };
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

/** SystemProgram transfer (instruction index 2). */
function transferIx(
  from: KeyPairSigner,
  to: Address,
  lamportsAmount: bigint
): Instruction {
  const data = new Uint8Array(12);
  const view = new DataView(data.buffer);
  view.setUint32(0, 2, true);
  view.setBigUint64(4, lamportsAmount, true);
  return {
    programAddress: SYSTEM_PROGRAM,
    accounts: [
      {
        address: from.address,
        role: AccountRole.WRITABLE_SIGNER,
        signer: from,
      } as never,
      { address: to, role: AccountRole.WRITABLE },
    ],
    data,
  };
}

/** Funds `to` with SOL: transfer from the funder when there is one, else airdrop. */
async function fund(
  url: string,
  rpc: Rpc<SolanaRpcApi>,
  funder: KeyPairSigner | undefined,
  to: Address,
  lamportsAmount: bigint
) {
  if (funder) {
    await makeSend(url, funder)([transferIx(funder, to, lamportsAmount)]);
    return;
  }
  await airdrop(rpc, to, lamportsAmount / 1_000_000_000n || 1n);
}

function createAccountIx(
  payer: KeyPairSigner,
  account: KeyPairSigner,
  lamportsAmount: bigint,
  space: bigint,
  owner: Address
): Instruction {
  const data = new Uint8Array(4 + 8 + 8 + 32);
  const view = new DataView(data.buffer);
  view.setUint32(0, 0, true);
  view.setBigUint64(4, lamportsAmount, true);
  view.setBigUint64(12, space, true);
  data.set(addr.encode(owner), 20);
  return {
    programAddress: SYSTEM_PROGRAM,
    accounts: [
      {
        address: payer.address,
        role: AccountRole.WRITABLE_SIGNER,
        signer: payer,
      } as never,
      {
        address: account.address,
        role: AccountRole.WRITABLE_SIGNER,
        signer: account,
      } as never,
    ],
    data,
  };
}

/** Connects to the validator and creates a fresh 6-decimal test USDC mint. */
export async function setupLocalnet(
  url: string,
  existingMint?: Address
): Promise<Localnet> {
  const rpc = createSolanaRpc(url);
  const funder = await loadFunder();
  // With a funder, it is also the mint authority (no extra wallet to fund).
  const mintAuthority = funder ?? (await generateKeyPairSigner());
  if (!funder) await airdrop(rpc, mintAuthority.address, 10n);
  if (existingMint)
    return { url, rpc, mint: existingMint, mintAuthority, funder };

  const mint = await generateKeyPairSigner();
  const rent = await rpc.getMinimumBalanceForRentExemption(82n).send();
  // InitializeMint2: tag 20, decimals, mint authority, no freeze authority.
  const init = new Uint8Array(1 + 1 + 32 + 1);
  init[0] = 20;
  init[1] = 6;
  init.set(addr.encode(mintAuthority.address), 2);
  init[34] = 0;
  await makeSend(
    url,
    mintAuthority
  )([
    createAccountIx(mintAuthority, mint, rent, 82n, TOKEN_PROGRAM_ADDRESS),
    {
      programAddress: TOKEN_PROGRAM_ADDRESS,
      accounts: [{ address: mint.address, role: AccountRole.WRITABLE }],
      data: init,
    },
  ]);
  return { url, rpc, mint: mint.address, mintAuthority, funder };
}

/** Creates (idempotent) the ATA of `owner`, paid by `payer`. */
export async function createAtaIx(
  payer: KeyPairSigner,
  owner: Address,
  mint: Address
): Promise<Instruction> {
  return {
    programAddress: ASSOCIATED_TOKEN_PROGRAM_ADDRESS,
    accounts: [
      {
        address: payer.address,
        role: AccountRole.WRITABLE_SIGNER,
        signer: payer,
      } as never,
      {
        address: await findAtaAddress(owner, mint),
        role: AccountRole.WRITABLE,
      },
      { address: owner, role: AccountRole.READONLY },
      { address: mint, role: AccountRole.READONLY },
      { address: SYSTEM_PROGRAM, role: AccountRole.READONLY },
      { address: TOKEN_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    data: new Uint8Array([1]),
  };
}

/** New funded wallet (SOL) with its USDC ATA and `usdcAmount` base units of test USDC. */
export async function newWallet(
  net: Localnet,
  usdcAmount = 0n
): Promise<Wallet> {
  const signer = await generateKeyPairSigner();
  // Enough for fees and the rent of the accounts a demo wallet creates (~0.01 SOL).
  await fund(
    net.url,
    net.rpc,
    net.funder,
    signer.address,
    net.funder ? 50_000_000n : 5_000_000_000n
  );
  const send = makeSend(net.url, signer);
  await send([await createAtaIx(signer, signer.address, net.mint)]);
  if (usdcAmount > 0n) await mintTo(net, signer.address, usdcAmount);
  const client = createKitSolvexClient({
    rpc: net.rpc as never,
    signer,
    mint: net.mint,
    send,
  });
  return { signer, address: signer.address, client, send };
}

export async function mintTo(net: Localnet, owner: Address, amount: bigint) {
  const ata = await findAtaAddress(owner, net.mint);
  const data = new Uint8Array(9);
  data[0] = 7;
  data.set(u64.encode(amount), 1);
  await makeSend(
    net.url,
    net.mintAuthority
  )([
    {
      programAddress: TOKEN_PROGRAM_ADDRESS,
      accounts: [
        { address: net.mint, role: AccountRole.WRITABLE },
        { address: ata, role: AccountRole.WRITABLE },
        {
          address: net.mintAuthority.address,
          role: AccountRole.READONLY_SIGNER,
          signer: net.mintAuthority,
        } as never,
      ],
      data,
    },
  ]);
}

/** USDC balance (base units) of the ATA of `owner`; 0 when it does not exist. */
export async function balanceOf(
  net: Localnet,
  owner: Address
): Promise<bigint> {
  try {
    const ata = await findAtaAddress(owner, net.mint);
    const { value } = await net.rpc.getTokenAccountBalance(ata).send();
    return BigInt(value.amount);
  } catch {
    return 0n;
  }
}

export const nowSeconds = () => BigInt(Math.floor(Date.now() / 1000));

/**
 * Waits until the cluster clock (block time) reaches `unixSeconds`.
 * Uses the `confirmed` slot: remote RPCs (Helius) answer -32004 "Block not available"
 * for the newest `processed` slot, so that error is retried instead of thrown.
 */
export async function waitForChainTime(net: Localnet, unixSeconds: bigint) {
  for (let i = 0; i < 240; i++) {
    try {
      const slot = await net.rpc.getSlot({ commitment: "confirmed" }).send();
      const t = await net.rpc.getBlockTime(slot).send();
      if (t !== null && BigInt(t) >= unixSeconds) return;
    } catch {
      // Block not available yet on this RPC node: try again.
    }
    await sleep(500);
  }
  throw new Error("Cluster clock did not reach the target time");
}

/** Custom program error code (Solvex 6000+, Anchor 2000+) found anywhere in the cause chain. */
export function customErrorCode(error: unknown): number | undefined {
  let current: unknown = error;
  for (let depth = 0; current && depth < 8; depth++) {
    const ctx = (current as { context?: { code?: unknown; index?: unknown } })
      .context;
    if (ctx && typeof ctx.code === "number" && ctx.index !== undefined)
      return ctx.code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

/** Asserts that `promise` rejects with the given custom program error code. */
export async function expectProgramError(
  promise: Promise<unknown>,
  code: number
): Promise<void> {
  try {
    await promise;
  } catch (error) {
    const got = customErrorCode(error);
    if (got !== code) {
      throw new Error(
        `Expected program error ${code}, got ${got ?? "none"}: ${String(error)}`,
        { cause: error }
      );
    }
    return;
  }
  throw new Error(`Expected program error ${code}, but the call succeeded`);
}
