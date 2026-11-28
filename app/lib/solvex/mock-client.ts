import { none, some, type Address } from "@solana/kit";
import {
  ACUERDO_DISCRIMINATOR,
  BOVEDA_DISCRIMINATOR,
  EstadoAcuerdo,
  EstadoBoveda,
  POLITICA_DISCRIMINATOR,
  REGLA_REPARTO_DISCRIMINATOR,
  type Acuerdo,
  type Boveda,
  type Politica,
  type ReglaReparto,
} from "../../generated/solvex";
import { findAcuerdoAddress, findBovedaAddress, findPoliticaAddress, findReglaRepartoAddress } from "./pdas";
import type { SolvexClient, TxResult, WithAddress } from "./types";

/**
 * In-memory adapter for working without devnet.
 *
 * It only records state transitions so the UI, backend and agent can be built in
 * parallel. It does NOT enforce the program rules (dates, quotas, limits): the
 * program is the source of truth. Share one store between several clients to
 * simulate several wallets acting on the same vaults.
 */
export type MockSolvexStore = {
  bovedas: Map<Address, Boveda>;
  politicas: Map<Address, Politica>;
  reglas: Map<Address, ReglaReparto>;
  acuerdos: Map<Address, Acuerdo>;
  txCount: number;
};

export const MOCK_USDC_MINT = "Gh9ZwEmdLJ8DscKNTkTqPbNwLNNBjuSzaG9Vp2KGtKJr" as Address;

export function createMockStore(): MockSolvexStore {
  return {
    bovedas: new Map(),
    politicas: new Map(),
    reglas: new Map(),
    acuerdos: new Map(),
    txCount: 0,
  };
}

export class MockSolvexError extends Error {
  constructor(message: string) {
    super(`[mock] ${message}`);
    this.name = "MockSolvexError";
  }
}

export function createMockSolvexClient(options: {
  signer: Address;
  store?: MockSolvexStore;
  mint?: Address;
}): SolvexClient {
  const { signer } = options;
  const store = options.store ?? createMockStore();
  const mint = options.mint ?? MOCK_USDC_MINT;

  const tx = (): TxResult => ({ signature: `mock-tx-${++store.txCount}` });
  const wrap = <T>(address: Address, data: T | undefined): WithAddress<T> | null =>
    data ? { address, data } : null;

  function boveda(address: Address): Boveda {
    const found = store.bovedas.get(address);
    if (!found) throw new MockSolvexError(`Boveda ${address} not found`);
    return found;
  }

  function acuerdo(address: Address): Acuerdo {
    const found = store.acuerdos.get(address);
    if (!found) throw new MockSolvexError(`Acuerdo ${address} not found`);
    return found;
  }

  function miembro(b: Boveda, wallet: Address) {
    const found = b.miembros.find((m) => m.wallet === wallet);
    if (!found) throw new MockSolvexError(`${wallet} is not a member`);
    return found;
  }

  return {
    signerAddress: signer,

    async getBoveda(address) {
      return wrap(address, store.bovedas.get(address));
    },
    async getAcuerdo(address) {
      return wrap(address, store.acuerdos.get(address));
    },
    async getRegla(owner) {
      const address = await findReglaRepartoAddress(owner);
      return wrap(address, store.reglas.get(address));
    },
    async getPolitica(bovedaAddress) {
      const address = await findPoliticaAddress(bovedaAddress);
      return wrap(address, store.politicas.get(address));
    },

    async crearBoveda(params) {
      const address = await findBovedaAddress(signer, params.id);
      if (store.bovedas.has(address)) throw new MockSolvexError("Boveda already exists");
      const politicaAddress = await findPoliticaAddress(address);
      store.bovedas.set(address, {
        discriminator: BOVEDA_DISCRIMINATOR,
        creador: signer,
        id: params.id,
        tipo: params.tipo,
        estado: EstadoBoveda.Activa,
        nombre: params.nombre,
        mint,
        destinatario: params.destinatario,
        montoMeta: params.montoMeta,
        vencimiento: params.vencimiento,
        diasGracia: params.diasGracia,
        periodo: params.periodo,
        modoExcedente: params.modoExcedente,
        totalAportado: 0n,
        miembros: params.miembros.map((m) => ({
          wallet: m.wallet,
          cuota: BigInt(m.cuota),
          aportado: 0n,
          deuda: 0n,
          saldoFavor: 0n,
          aproboDestinatario: false,
          reintegrado: false,
        })),
        destinatarioPropuesto: none(),
        bump: 255,
      });
      store.politicas.set(politicaAddress, {
        discriminator: POLITICA_DISCRIMINATOR,
        boveda: address,
        agente: params.agente ?? ("11111111111111111111111111111111" as Address),
        destinosPermitidos: params.destinosPermitidos ?? [],
        montoMaximo: params.montoMaximo ?? 0n,
        bump: 255,
      });
      return { ...tx(), boveda: address };
    },

    async aportar({ boveda: address, monto }) {
      const b = boveda(address);
      miembro(b, signer).aportado += monto;
      b.totalAportado += monto;
      return tx();
    },

    async liberar({ boveda: address }) {
      const b = boveda(address);
      if (b.estado !== EstadoBoveda.Activa) throw new MockSolvexError("Boveda is not active");
      b.estado = EstadoBoveda.Liberada;
      return tx();
    },

    async reintegrarExcedente({ boveda: address, miembro: wallet }) {
      miembro(boveda(address), wallet).reintegrado = true;
      return tx();
    },

    async cancelar({ boveda: address }) {
      const b = boveda(address);
      miembro(b, signer);
      b.estado = EstadoBoveda.Cancelada;
      return tx();
    },

    async reembolsar({ boveda: address, miembro: wallet }) {
      const b = boveda(address);
      const m = miembro(b, wallet);
      b.totalAportado -= m.aportado;
      m.aportado = 0n;
      m.reintegrado = true;
      return tx();
    },

    async retirar({ boveda: address, monto }) {
      const b = boveda(address);
      b.totalAportado -= monto;
      return tx();
    },

    async cerrarBoveda({ boveda: address }) {
      boveda(address);
      store.bovedas.delete(address);
      store.politicas.delete(await findPoliticaAddress(address));
      return tx();
    },

    async proponerDestinatario({ boveda: address, nuevoDestinatario }) {
      const b = boveda(address);
      b.destinatarioPropuesto = some(nuevoDestinatario);
      b.miembros.forEach((m) => (m.aproboDestinatario = m.wallet === signer));
      return tx();
    },

    async aprobarDestinatario({ boveda: address }) {
      const b = boveda(address);
      miembro(b, signer).aproboDestinatario = true;
      const pending = b.destinatarioPropuesto;
      if (pending.__option === "Some" && b.miembros.every((m) => m.aproboDestinatario)) {
        b.destinatario = pending.value;
        b.destinatarioPropuesto = none();
        b.miembros.forEach((m) => (m.aproboDestinatario = false));
      }
      return tx();
    },

    async crearRegla({ destinos }) {
      const address = await findReglaRepartoAddress(signer);
      store.reglas.set(address, {
        discriminator: REGLA_REPARTO_DISCRIMINATOR,
        owner: signer,
        mint,
        destinos: destinos.map((d) => ({ destino: d.destino, bps: d.bps })),
        bump: 255,
      });
      return { ...tx(), regla: address };
    },

    async repartirCobro() {
      if (!store.reglas.has(await findReglaRepartoAddress(signer))) {
        throw new MockSolvexError("ReglaReparto not found");
      }
      return tx();
    },

    async cerrarRegla() {
      store.reglas.delete(await findReglaRepartoAddress(signer));
      return tx();
    },

    async crearAcuerdo(params) {
      const address = await findAcuerdoAddress(signer, params.id);
      store.acuerdos.set(address, {
        discriminator: ACUERDO_DISCRIMINATOR,
        pagador: signer,
        cobrador: params.cobrador,
        id: params.id,
        mint,
        monto: params.monto,
        monedaOrigen: params.monedaOrigen,
        monedaDestino: params.monedaDestino,
        politica: await findPoliticaAddress(params.bovedaCobrador),
        rutaId: "",
        destino: none(),
        plazo: params.plazo,
        estado: EstadoAcuerdo.Creado,
        bump: 255,
      });
      return { ...tx(), acuerdo: address };
    },

    async aceptarAcuerdo({ acuerdo: address }) {
      acuerdo(address).estado = EstadoAcuerdo.Aceptado;
      return tx();
    },

    async ejecutarRuta({ acuerdo: address, rutaId, destino }) {
      const a = acuerdo(address);
      a.rutaId = rutaId;
      a.destino = some(destino);
      a.estado = EstadoAcuerdo.RutaRegistrada;
      return tx();
    },

    async confirmarEntrega({ acuerdo: address }) {
      acuerdo(address);
      store.acuerdos.delete(address);
      return tx();
    },

    async reembolsarAcuerdo({ acuerdo: address }) {
      acuerdo(address);
      store.acuerdos.delete(address);
      return tx();
    },
  };
}
