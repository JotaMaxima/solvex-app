import {
  getAddressEncoder,
  getProgramDerivedAddress,
  getU64Encoder,
  type Address,
} from "@solana/kit";
import { SOLVEX_PROGRAM_ADDRESS } from "../../generated/solvex";

// Seeds mirror anchor/programs/solvex/src/constants.rs. Codama cannot generate
// `Boveda` / `Acuerdo` PDAs because their seeds read fields of the account itself.

export const TOKEN_PROGRAM_ADDRESS =
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" as Address;
export const ASSOCIATED_TOKEN_PROGRAM_ADDRESS =
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL" as Address;

const text = new TextEncoder();
const address = getAddressEncoder();
const u64 = getU64Encoder();

async function pda(seeds: Uint8Array[]): Promise<Address> {
  const [found] = await getProgramDerivedAddress({
    programAddress: SOLVEX_PROGRAM_ADDRESS,
    seeds,
  });
  return found;
}

/** `["boveda", creador, id.to_le_bytes()]` */
export function findBovedaAddress(creador: Address, id: bigint): Promise<Address> {
  return pda([text.encode("boveda"), new Uint8Array(address.encode(creador)), new Uint8Array(u64.encode(id))]);
}

/** `["acuerdo", pagador, id.to_le_bytes()]` */
export function findAcuerdoAddress(pagador: Address, id: bigint): Promise<Address> {
  return pda([text.encode("acuerdo"), new Uint8Array(address.encode(pagador)), new Uint8Array(u64.encode(id))]);
}

/** `["politica", boveda]` */
export function findPoliticaAddress(boveda: Address): Promise<Address> {
  return pda([text.encode("politica"), new Uint8Array(address.encode(boveda))]);
}

/** `["reparto", owner]` */
export function findReglaRepartoAddress(owner: Address): Promise<Address> {
  return pda([text.encode("reparto"), new Uint8Array(address.encode(owner))]);
}

/** Associated token account of `owner` for `mint` (classic SPL Token program). */
export async function findAtaAddress(owner: Address, mint: Address): Promise<Address> {
  const [found] = await getProgramDerivedAddress({
    programAddress: ASSOCIATED_TOKEN_PROGRAM_ADDRESS,
    seeds: [address.encode(owner), address.encode(TOKEN_PROGRAM_ADDRESS), address.encode(mint)],
  });
  return found;
}
