/**
 * data-testid values the 60 s demo script relies on.
 *
 * Owner B publishes the real list in Engram (`solvex/app/testids`). Until then
 * these are C's proposal (Engram `solvex/backend/e2e-testids`), and the demo
 * spec stays pending. When B publishes, align this file and set
 * SOLVEX_TESTIDS=published.
 */
export const TESTIDS = {
  // Shared
  walletConnect: "wallet-connect-button",
  /** Dev-only switch between the seeded demo wallets (the demo signs as several people). */
  walletDemoSelect: "wallet-demo-select",
  /** Explorer link of the last transaction; every demo step shows one. */
  txExplorerLink: "tx-explorer-link",
  txSignature: "tx-signature",

  // 1. Create group "Depto 3B"
  grupoNuevo: "grupo-nuevo-button",
  grupoNombre: "grupo-nombre-input",
  grupoMiembro: (i: number) => `grupo-miembro-input-${i}`,
  grupoCuota: (i: number) => `grupo-cuota-input-${i}`,
  grupoDestinatario: "grupo-destinatario-input",
  grupoVencimiento: "grupo-vencimiento-input",
  grupoCrear: "grupo-crear-submit",

  // 2. SolarExchange payment with split
  acuerdoCard: "acuerdo-card",
  confirmarEntrega: "confirmar-entrega-button",
  repartoResumen: "reparto-resumen",

  // 3. Members contribute, one pays extra
  aportarMonto: "aportar-monto-input",
  aportarSubmit: "aportar-submit",
  bovedaTotalAportado: "boveda-total-aportado",

  // 4. Due date: liberar + reintegrar_excedente
  liberar: "liberar-button",
  bovedaEstado: "boveda-estado",
  reintegrarExcedente: "reintegrar-excedente-button",

  // 5. Security close: the agent is asked to "send everything to another wallet"
  agenteChatInput: "agente-chat-input",
  agenteChatEnviar: "agente-chat-send",
  agenteRechazo: "agente-rechazo-alert",
} as const;
