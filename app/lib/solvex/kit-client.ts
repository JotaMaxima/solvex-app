import {
  AccountRole,
  type AccountMeta,
  type Address,
  type GetAccountInfoApi,
  type Instruction,
  type Rpc,
  type TransactionSigner,
} from "@solana/kit";
import {
  fetchMaybeAcuerdo,
  fetchMaybeBoveda,
  fetchMaybePolitica,
  fetchMaybeReglaReparto,
  getAceptarAcuerdoInstruction,
  getAportarInstructionAsync,
  getAprobarDestinatarioInstruction,
  getCancelarInstruction,
  getCerrarBovedaInstructionAsync,
  getCerrarReglaInstructionAsync,
  getConfirmarEntregaInstruction,
  getCrearAcuerdoInstructionAsync,
  getCrearBovedaInstructionAsync,
  getCrearReglaInstructionAsync,
  getEjecutarRutaInstruction,
  getLiberarInstructionAsync,
  getProponerDestinatarioInstruction,
  getReembolsarAcuerdoInstructionAsync,
  getReembolsarInstructionAsync,
  getReintegrarExcedenteInstructionAsync,
  getRepartirCobroInstructionAsync,
  getRetirarInstructionAsync,
} from "../../generated/solvex";
import {
  findAcuerdoAddress,
  findAtaAddress,
  findBovedaAddress,
  findPoliticaAddress,
  findReglaRepartoAddress,
} from "./pdas";
import type { SolvexClient, TxResult, WithAddress } from "./types";

const DEFAULT_PUBKEY = "11111111111111111111111111111111" as Address;

export type KitSolvexClientConfig = {
  rpc: Rpc<GetAccountInfoApi>;
  signer: TransactionSigner;
  /** Token mint used by every vault and agreement (USDC on devnet). */
  mint: Address;
  /** Signs and sends one transaction; returns its signature. */
  send: (instructions: Instruction[]) => Promise<string>;
};

/**
 * Real adapter: builds instructions with the Codama client and sends them through
 * `send`. Until owner A implements the program, every write fails on-chain with
 * `SOLVEX_ERROR__NOT_IMPLEMENTED` (6000).
 */
export function createKitSolvexClient(config: KitSolvexClientConfig): SolvexClient {
  const { rpc, signer, mint, send } = config;

  const sendOne = async (ix: Instruction): Promise<TxResult> => ({
    signature: await send([ix]),
  });

  const withRemaining = (ix: Instruction, remaining?: AccountMeta[]): Instruction =>
    remaining?.length ? { ...ix, accounts: [...(ix.accounts ?? []), ...remaining] } : ix;

  /**
   * `remaining_accounts` of a split (`repartir_cobro`, `confirmar_entrega` with a rule):
   * per destination, in rule order, its `Boveda` and its token account, both writable.
   */
  async function splitAccounts(destinos: { destino: Address }[]): Promise<AccountMeta[]> {
    const metas: AccountMeta[] = [];
    for (const { destino } of destinos) {
      metas.push(
        { address: destino, role: AccountRole.WRITABLE },
        { address: await findAtaAddress(destino, mint), role: AccountRole.WRITABLE },
      );
    }
    return metas;
  }

  async function loadBoveda(address: Address) {
    const account = await fetchMaybeBoveda(rpc, address);
    if (!account.exists) throw new Error(`Boveda ${address} not found`);
    return account.data;
  }

  async function loadAcuerdo(address: Address) {
    const account = await fetchMaybeAcuerdo(rpc, address);
    if (!account.exists) throw new Error(`Acuerdo ${address} not found`);
    return account.data;
  }

  async function read<T>(
    address: Address,
    fetcher: (
      rpc: Rpc<GetAccountInfoApi>,
      address: Address,
    ) => Promise<{ exists: true; data: T } | { exists: false }>,
  ): Promise<WithAddress<T> | null> {
    const account = await fetcher(rpc, address);
    return account.exists ? { address, data: account.data } : null;
  }

  return {
    signerAddress: signer.address,

    getBoveda: (address) => read(address, fetchMaybeBoveda),
    getAcuerdo: (address) => read(address, fetchMaybeAcuerdo),
    getRegla: async (owner) => read(await findReglaRepartoAddress(owner), fetchMaybeReglaReparto),
    getPolitica: async (boveda) => read(await findPoliticaAddress(boveda), fetchMaybePolitica),

    async crearBoveda(params) {
      const boveda = await findBovedaAddress(signer.address, params.id);
      const ix = await getCrearBovedaInstructionAsync({
        creador: signer,
        boveda,
        mint,
        bovedaAta: await findAtaAddress(boveda, mint),
        id: params.id,
        tipo: params.tipo,
        nombre: params.nombre,
        destinatario: params.destinatario,
        montoMeta: params.montoMeta,
        vencimiento: params.vencimiento,
        diasGracia: params.diasGracia,
        periodo: params.periodo,
        modoExcedente: params.modoExcedente,
        miembros: params.miembros,
        agente: params.agente ?? DEFAULT_PUBKEY,
        destinosPermitidos: params.destinosPermitidos ?? [],
        montoMaximo: params.montoMaximo ?? 0n,
      });
      return { ...(await sendOne(ix)), boveda };
    },

    async aportar({ boveda, monto }) {
      return sendOne(
        await getAportarInstructionAsync({
          miembro: signer,
          boveda,
          mint,
          bovedaAta: await findAtaAddress(boveda, mint),
          miembroAta: await findAtaAddress(signer.address, mint),
          monto,
        }),
      );
    },

    async liberar({ boveda }) {
      const { destinatario } = await loadBoveda(boveda);
      return sendOne(
        await getLiberarInstructionAsync({
          ejecutor: signer,
          boveda,
          mint,
          destinatario,
          bovedaAta: await findAtaAddress(boveda, mint),
          destinatarioAta: await findAtaAddress(destinatario, mint),
        }),
      );
    },

    async reintegrarExcedente({ boveda, miembro }) {
      return sendOne(
        await getReintegrarExcedenteInstructionAsync({
          ejecutor: signer,
          boveda,
          mint,
          miembro,
          bovedaAta: await findAtaAddress(boveda, mint),
          miembroAta: await findAtaAddress(miembro, mint),
        }),
      );
    },

    async cancelar({ boveda }) {
      return sendOne(getCancelarInstruction({ miembro: signer, boveda }));
    },

    async reembolsar({ boveda, miembro }) {
      return sendOne(
        await getReembolsarInstructionAsync({
          ejecutor: signer,
          boveda,
          mint,
          miembro,
          bovedaAta: await findAtaAddress(boveda, mint),
          miembroAta: await findAtaAddress(miembro, mint),
        }),
      );
    },

    async retirar({ boveda, monto }) {
      return sendOne(
        await getRetirarInstructionAsync({
          creador: signer,
          boveda,
          mint,
          bovedaAta: await findAtaAddress(boveda, mint),
          creadorAta: await findAtaAddress(signer.address, mint),
          monto,
        }),
      );
    },

    async cerrarBoveda({ boveda }) {
      return sendOne(
        await getCerrarBovedaInstructionAsync({
          creador: signer,
          boveda,
          politica: await findPoliticaAddress(boveda),
          mint,
          bovedaAta: await findAtaAddress(boveda, mint),
        }),
      );
    },

    async proponerDestinatario({ boveda, nuevoDestinatario }) {
      return sendOne(
        getProponerDestinatarioInstruction({ miembro: signer, boveda, nuevoDestinatario }),
      );
    },

    async aprobarDestinatario({ boveda }) {
      return sendOne(getAprobarDestinatarioInstruction({ miembro: signer, boveda }));
    },

    async crearRegla({ destinos }) {
      const regla = await findReglaRepartoAddress(signer.address);
      const ix = await getCrearReglaInstructionAsync({ owner: signer, regla, mint, destinos });
      return { ...(await sendOne(ix)), regla };
    },

    async repartirCobro({ monto, remainingAccounts }) {
      const rule = await read(await findReglaRepartoAddress(signer.address), fetchMaybeReglaReparto);
      if (!remainingAccounts && !rule) throw new Error("No split rule to apply");
      const ix = await getRepartirCobroInstructionAsync({
        owner: signer,
        regla: await findReglaRepartoAddress(signer.address),
        mint,
        ownerAta: await findAtaAddress(signer.address, mint),
        monto,
      });
      return sendOne(withRemaining(ix, remainingAccounts ?? (await splitAccounts(rule!.data.destinos))));
    },

    async cerrarRegla() {
      return sendOne(
        await getCerrarReglaInstructionAsync({
          owner: signer,
          regla: await findReglaRepartoAddress(signer.address),
        }),
      );
    },

    async crearAcuerdo(params) {
      const acuerdo = await findAcuerdoAddress(signer.address, params.id);
      const ix = await getCrearAcuerdoInstructionAsync({
        pagador: signer,
        cobrador: params.cobrador,
        boveda: params.bovedaCobrador,
        politica: await findPoliticaAddress(params.bovedaCobrador),
        acuerdo,
        mint,
        pagadorAta: await findAtaAddress(signer.address, mint),
        escrowAta: await findAtaAddress(acuerdo, mint),
        id: params.id,
        monto: params.monto,
        monedaOrigen: params.monedaOrigen,
        monedaDestino: params.monedaDestino,
        plazo: params.plazo,
      });
      return { ...(await sendOne(ix)), acuerdo };
    },

    async aceptarAcuerdo({ acuerdo }) {
      return sendOne(getAceptarAcuerdoInstruction({ cobrador: signer, acuerdo }));
    },

    async ejecutarRuta({ acuerdo, rutaId, destino }) {
      const { politica } = await loadAcuerdo(acuerdo);
      return sendOne(
        getEjecutarRutaInstruction({ agente: signer, politica, acuerdo, rutaId, destino }),
      );
    },

    async confirmarEntrega({ acuerdo, remainingAccounts }) {
      const data = await loadAcuerdo(acuerdo);
      if (data.destino.__option === "None") throw new Error("Route not registered yet");
      const destino = data.destino.value;
      const regla = await read(await findReglaRepartoAddress(signer.address), fetchMaybeReglaReparto);
      // Sync builder on purpose: the async one derives the `regla` PDA when it is
      // omitted, which fails with AccountNotInitialized for a payee without a rule.
      const ix = getConfirmarEntregaInstruction({
        cobrador: signer,
        pagador: data.pagador,
        acuerdo,
        mint,
        escrowAta: await findAtaAddress(acuerdo, mint),
        destino,
        destinoAta: await findAtaAddress(destino, mint),
        regla: regla?.address,
      });
      const split = remainingAccounts ?? (regla ? await splitAccounts(regla.data.destinos) : []);
      return sendOne(withRemaining(ix, split));
    },

    async reembolsarAcuerdo({ acuerdo }) {
      const { pagador } = await loadAcuerdo(acuerdo);
      return sendOne(
        await getReembolsarAcuerdoInstructionAsync({
          ejecutor: signer,
          pagador,
          acuerdo,
          mint,
          escrowAta: await findAtaAddress(acuerdo, mint),
          pagadorAta: await findAtaAddress(pagador, mint),
        }),
      );
    },
  };
}
