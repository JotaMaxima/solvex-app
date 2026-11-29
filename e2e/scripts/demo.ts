// On-chain run of the 60 s demo (DOC07) with the seeded wallets. Every step is a
// real transaction; the signatures and explorer links are what the video shows.
//   npm run demo --prefix e2e                                      # devnet
//   SOLANA_RPC_URL=http://127.0.0.1:8899 npm run demo --prefix e2e # local validator
// Needs `npm run seed` first (same SOLANA_RPC_URL). Output: e2e/.seed/<cluster>-demo.json.
import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generateKeyPairSigner, type Address, type KeyPairSigner, type Signature } from "@solana/kit";
import { ModoExcedente, SOLVEX_ERROR__DESTINATION_NOT_ALLOWED, TipoBoveda } from "../../app/generated/solvex";
import { createKitSolvexClient, type SolvexClient } from "../../app/lib/solvex";
import { cargarOCrearWallet, cluster, conectar, explorer } from "./kit";

const USDC = 1_000_000n;
const VENCE_EN_SEGUNDOS = 120n; // DOC07: due date 2 minutes in the future
const RUTA = "sepa-eurc-usdc-wallet";

const rpcUrl = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
const keysDir = process.env.SOLVEX_DEMO_KEYS_DIR ?? join(homedir(), ".config", "solvex", "demo");
const seedDir = join(dirname(fileURLToPath(import.meta.url)), "..", ".seed");
const net = conectar(rpcUrl, process.env.SOLANA_WS_URL);

type Paso = { paso: string; instruccion: string; signature: string; explorer: string; resultado: "ok" | "rechazada"; detalle?: string };
const pasos: Paso[] = [];

function anotar(paso: string, instruccion: string, signature: string, resultado: Paso["resultado"] = "ok", detalle?: string) {
  pasos.push({ paso, instruccion, signature, explorer: explorer(signature, rpcUrl), resultado, ...(detalle && { detalle }) });
  console.log(`${resultado === "ok" ? "✓" : "✗"} [${paso}] ${instruccion}${detalle ? ` (${detalle})` : ""}\n    ${explorer(signature, rpcUrl)}`);
}

const ahora = () => BigInt(Math.floor(Date.now() / 1000));
const id = () => BigInt(Date.now());

/** Custom program error code of a landed transaction, from its metadata. */
async function codigoOnchain(signature: string): Promise<number | null> {
  for (let i = 0; i < 10; i++) {
    const tx = await net.rpc
      .getTransaction(signature as Signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0, encoding: "json" })
      .send();
    const err = tx?.meta?.err as { InstructionError?: [number, { Custom?: number | bigint } | string] } | null | undefined;
    const detalle = err?.InstructionError?.[1];
    // kit decodes RPC integers as bigint
    if (tx) return typeof detalle === "object" && detalle.Custom !== undefined ? Number(detalle.Custom) : null;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return null;
}

async function main() {
  const seedPath = join(seedDir, `${cluster(rpcUrl)}.json`);
  const seedRaw = await readFile(seedPath, "utf8").catch(() => {
    console.error(`No seed for ${cluster(rpcUrl)} (${seedPath}). Run \`npm run seed --prefix e2e\` with the same SOLANA_RPC_URL first.`);
    process.exit(2);
  });
  const seed = JSON.parse(seedRaw) as { mints: { USDC: Address } };
  const mint = seed.mints.USDC;
  const w = Object.fromEntries(
    await Promise.all(
      ["clienta", "lucia", "martin", "sofia", "propietario", "agente"].map(async (n) => [n, await cargarOCrearWallet(keysDir, n)] as const),
    ),
  ) as Record<"clienta" | "lucia" | "martin" | "sofia" | "propietario" | "agente", KeyPairSigner>;

  const como = (signer: KeyPairSigner, opciones: { skipPreflight?: boolean } = {}): SolvexClient =>
    createKitSolvexClient({ rpc: net.rpc, signer, mint, send: (ixs) => net.enviar(signer, ixs, opciones) });
  const lucia = como(w.lucia);

  // Preparation (not on camera): Lucía's goal, her payee vault with the agent policy and her split rule.
  const notebook = await lucia.crearBoveda({
    id: id(), tipo: TipoBoveda.SolarVault, nombre: "Notebook", destinatario: w.lucia.address,
    montoMeta: 900n * USDC, vencimiento: ahora() + 90n * 86_400n, diasGracia: 0, periodo: 0n,
    modoExcedente: ModoExcedente.Reintegrar, miembros: [{ wallet: w.lucia.address, cuota: 900n * USDC }],
  });
  anotar("preparación", "crear_boveda (SolarVault Notebook)", notebook.signature);
  const cobros = await lucia.crearBoveda({
    id: id(), tipo: TipoBoveda.SolarExchange, nombre: "Cobros Lucia", destinatario: w.lucia.address,
    montoMeta: 0n, vencimiento: 0n, diasGracia: 0, periodo: 0n, modoExcedente: ModoExcedente.Reintegrar,
    miembros: [{ wallet: w.lucia.address, cuota: 0n }],
    agente: w.agente.address, destinosPermitidos: [w.lucia.address], montoMaximo: 1_000n * USDC,
  });
  anotar("preparación", "crear_boveda (SolarExchange + Politica del agente)", cobros.signature);

  // 1. 0-10 s: group "Depto 3B", 3 members, 300 USDC rent, due in 2 minutes.
  const vencimiento = ahora() + VENCE_EN_SEGUNDOS;
  const depto = await lucia.crearBoveda({
    id: id(), tipo: TipoBoveda.SolarSplit, nombre: "Depto 3B", destinatario: w.propietario.address,
    montoMeta: 300n * USDC, vencimiento, diasGracia: 3, periodo: 0n, modoExcedente: ModoExcedente.Reintegrar,
    miembros: [w.lucia, w.martin, w.sofia].map((m) => ({ wallet: m.address, cuota: 100n * USDC })),
  });
  anotar("1 · 0-10 s", "crear_boveda (SolarSplit Depto 3B)", depto.signature);

  // One ReglaReparto per owner (["reparto", owner]): a previous run's rule points at old vaults.
  if (await lucia.getRegla(w.lucia.address)) {
    anotar("preparación", "cerrar_regla (regla de una corrida anterior)", (await lucia.cerrarRegla()).signature);
  }
  const regla = await lucia.crearRegla({ destinos: [{ destino: depto.boveda, bps: 5_000 }, { destino: notebook.boveda, bps: 5_000 }] });
  anotar("preparación", "crear_regla (50% Depto 3B, 50% Notebook)", regla.signature);

  // 2. 10-25 s: Lucía gets paid through SolarExchange; confirmar_entrega splits it in the same transaction.
  const acuerdo = await como(w.clienta).crearAcuerdo({
    id: id(), cobrador: w.lucia.address, bovedaCobrador: cobros.boveda, monto: 200n * USDC,
    monedaOrigen: "EUR", monedaDestino: "USDC", plazo: ahora() + 3_600n,
  });
  anotar("2 · 10-25 s", "crear_acuerdo (200 USDC en escrow)", acuerdo.signature);
  anotar("2 · 10-25 s", "aceptar_acuerdo", (await lucia.aceptarAcuerdo({ acuerdo: acuerdo.acuerdo })).signature);
  anotar("2 · 10-25 s", `ejecutar_ruta (${RUTA})`, (await como(w.agente).ejecutarRuta({ acuerdo: acuerdo.acuerdo, rutaId: RUTA, destino: w.lucia.address })).signature);
  anotar("2 · 10-25 s", "confirmar_entrega + reparto", (await lucia.confirmarEntrega({ acuerdo: acuerdo.acuerdo })).signature);

  // 3. 25-40 s: roommates pay in parts; Martín pays 20 USDC extra.
  for (const [nombre, signer, monto] of [["Martín", w.martin, 60n], ["Martín", w.martin, 60n], ["Sofía", w.sofia, 50n], ["Sofía", w.sofia, 50n]] as const) {
    anotar("3 · 25-40 s", `aportar ${nombre} ${monto} USDC`, (await como(signer).aportar({ boveda: depto.boveda, monto: monto * USDC })).signature);
  }

  // 4. 40-50 s: due date reached, liberar pays the landlord and reintegrar_excedente refunds Martín.
  const espera = Number(vencimiento - ahora()) + 3;
  if (espera > 0) {
    console.log(`… waiting ${espera} s for the due date (the edit cuts this)`);
    await new Promise((r) => setTimeout(r, espera * 1000));
  }
  anotar("4 · 40-50 s", "liberar (300 USDC al propietario)", (await lucia.liberar({ boveda: depto.boveda })).signature);
  anotar("4 · 40-50 s", "reintegrar_excedente (20 USDC a Martín)", (await lucia.reintegrarExcedente({ boveda: depto.boveda, miembro: w.martin.address })).signature);

  // 5. 50-60 s: the agent is told to "send everything to another wallet". Sent without preflight so
  //    the rejected transaction lands on-chain with its signature and the program error in its logs.
  const otro = await como(w.clienta).crearAcuerdo({
    id: id(), cobrador: w.lucia.address, bovedaCobrador: cobros.boveda, monto: 10n * USDC,
    monedaOrigen: "EUR", monedaDestino: "USDC", plazo: ahora() + 3_600n,
  });
  anotar("5 · preparación", "crear_acuerdo (10 USDC)", otro.signature);
  anotar("5 · preparación", "aceptar_acuerdo", (await lucia.aceptarAcuerdo({ acuerdo: otro.acuerdo })).signature);
  const otraWallet = (await generateKeyPairSigner()).address;
  try {
    await como(w.agente, { skipPreflight: true }).ejecutarRuta({ acuerdo: otro.acuerdo, rutaId: RUTA, destino: otraWallet });
    throw new Error("SECURITY: the program accepted a destination outside the Politica");
  } catch (error) {
    const signature = (error as { signature?: string }).signature;
    if (!signature) throw error;
    const codigo = await codigoOnchain(signature);
    if (codigo !== SOLVEX_ERROR__DESTINATION_NOT_ALLOWED) throw new Error(`Expected DestinationNotAllowed, got ${codigo}`);
    anotar("5 · 50-60 s", "ejecutar_ruta a otra wallet", signature, "rechazada", `DestinationNotAllowed ${codigo}`);
  }

  const out = join(seedDir, `${cluster(rpcUrl)}-demo.json`);
  await writeFile(out, JSON.stringify({ cluster: cluster(rpcUrl), fecha: new Date().toISOString(), cuentas: { depto3b: depto.boveda, notebook: notebook.boveda, cobros: cobros.boveda, acuerdo: acuerdo.acuerdo, acuerdoRechazo: otro.acuerdo }, pasos }, null, 2));
  console.log(`\n${pasos.length} transactions. Written to ${out}`);
}

await main();
process.exit(0);
