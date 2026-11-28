import type { Address } from "@solana/kit";
import type { Boveda, WithAddress } from "./solvex";

/** Where the cron reads the on-chain vaults from (RPC, or the mock store). */
export interface BovedaSource {
  listar(): Promise<WithAddress<Boveda>[]>;
}

/** Off-chain reminder for one member. Mapping a wallet to email/push is the adapter's job. */
export type Notificacion = {
  boveda: Address;
  nombre: string;
  destinatario: Address;
  faltante: bigint;
  vencimiento: bigint;
};

export interface Notifier {
  enviar(notificacion: Notificacion): Promise<void>;
}

/** Remembers which reminders were already sent, so each one goes out once. */
export interface AlertLog {
  yaEnviada(clave: string): Promise<boolean>;
  registrar(clave: string): Promise<void>;
}
