// Stable data-testid values for the E2E suite (owner C). Renaming one is a
// breaking change for e2e/: announce it and update odd/tasks/app.md.

export const TID = {
  // Mock mode identity switcher
  actingAs: "acting-as-select",

  // Transaction signature (one per action; `data-action` names the instruction)
  txSignature: "tx-signature",
  txExplorerLink: "tx-explorer-link",
  txError: "tx-error",

  // Demo step 1: create group (crear_boveda, SolarSplit)
  createGroupForm: "create-group-form",
  createGroupName: "create-group-name",
  createGroupRecipient: "create-group-recipient",
  createGroupDueMinutes: "create-group-due-minutes",
  createGroupGraceDays: "create-group-grace-days",
  createGroupSurplusMode: "create-group-surplus-mode",
  createGroupRepeatDays: "create-group-repeat-days",
  createGroupMemberWallet: (i: number) => `create-group-member-wallet-${i}`,
  createGroupMemberQuota: (i: number) => `create-group-member-quota-${i}`,
  createGroupAddMember: "create-group-add-member",
  createGroupSubmit: "create-group-submit",
  groupLink: (address: string) => `group-link-${address}`,

  // Demo step 3: contribute (aportar)
  contributeForm: "contribute-form",
  contributeAmount: "contribute-amount",
  contributeSubmit: "contribute-submit",

  // Pool status
  poolStatus: "pool-status",
  poolCollected: "pool-collected",
  poolTarget: "pool-target",
  poolPhase: "pool-phase",
  memberRow: (wallet: string) => `member-row-${wallet}`,
  memberPending: (wallet: string) => `member-pending-${wallet}`,
  memberSurplus: (wallet: string) => `member-surplus-${wallet}`,

  // Demo step 4: release (liberar) + refund surplus (reintegrar_excedente)
  releaseButton: "release-button",
  refundSurplusButton: (wallet: string) => `refund-surplus-button-${wallet}`,

  // SolarVault goals and split rule
  goalForm: "goal-form",
  goalName: "goal-name",
  goalTarget: "goal-target",
  goalDueDate: "goal-due-date",
  goalSubmit: "goal-submit",
  goalCard: (address: string) => `goal-card-${address}`,
  splitRuleForm: "split-rule-form",
  splitRuleShare: (i: number) => `split-rule-share-${i}`,
  splitRuleTotal: "split-rule-total",
  splitRuleError: "split-rule-error",
  splitRuleSubmit: "split-rule-submit",

  // App shell
  modeBadge: "adapter-mode",
  fillDemoData: "fill-demo-data",

  // SolarExchange
  payeeVaultCreate: "payee-vault-create-button",
  quoteRail: "quote-origin-rail",
  quoteAmount: "quote-amount",
  agreementCreate: "agreement-create-button",
  agreementAccept: "agreement-accept-button",
  agentRegisterRoute: "agent-register-route-button",
  routeOption: (id: string) => `route-option-${id}`,
  routeSelect: (id: string) => `route-select-${id}`,
  agreementStatus: "agreement-status",
  // Demo step 2: confirm delivery (confirmar_entrega)
  confirmDeliveryButton: "confirm-delivery-button",
  // Demo step 5: divert attempt (ejecutar_ruta to a wallet outside the policy)
  divertAttemptButton: "divert-attempt-button",
  divertResult: "divert-result",
} as const;
