import {
  getBase58Decoder,
  getBase64Encoder,
  type Address,
  type Base58EncodedBytes,
  type GetProgramAccountsApi,
  type Rpc,
} from "@solana/kit";
import type { BovedaSource } from "../ports";
import { BOVEDA_DISCRIMINATOR, getBovedaDecoder, SOLVEX_PROGRAM_ADDRESS } from "../solvex";

/** Reads every `Boveda` of the program through the RPC (Helius in production). */
export function createRpcBovedaSource(
  rpc: Rpc<GetProgramAccountsApi>,
  programAddress: Address = SOLVEX_PROGRAM_ADDRESS,
): BovedaSource {
  const discriminator = getBase58Decoder().decode(BOVEDA_DISCRIMINATOR) as Base58EncodedBytes;
  const decoder = getBovedaDecoder();
  const base64 = getBase64Encoder();

  return {
    async listar() {
      const cuentas = await rpc
        .getProgramAccounts(programAddress, {
          encoding: "base64",
          filters: [{ memcmp: { offset: 0n, bytes: discriminator, encoding: "base58" } }],
        })
        .send();
      return cuentas.map(({ pubkey, account }) => ({
        address: pubkey,
        data: decoder.decode(base64.encode(account.data[0])),
      }));
    },
  };
}
