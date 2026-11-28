use anchor_lang::prelude::*;

/// Every error the Solvex program can return.
///
/// `NotImplemented` MUST stay first (code 6000): the contract smoke tests and the
/// TypeScript clients rely on it while instruction bodies are still stubs.
/// Append new variants at the end so existing codes never shift.
#[error_code]
pub enum SolvexError {
    #[msg("Instruction not implemented yet")]
    NotImplemented,

    // --- Generic -----------------------------------------------------------
    #[msg("Signer is not authorized for this action")]
    Unauthorized,
    #[msg("Amount must be greater than zero")]
    InvalidAmount,
    #[msg("Arithmetic overflow")]
    MathOverflow,
    #[msg("Token mint does not match the account mint")]
    InvalidMint,
    #[msg("Token account does not match the expected one")]
    InvalidTokenAccount,

    // --- crear_boveda --------------------------------------------------------
    #[msg("Vault type is not valid for this action")]
    InvalidVaultType,
    #[msg("A vault cannot have more than 10 members")]
    TooManyMembers,
    #[msg("A vault needs at least one member")]
    NoMembers,
    #[msg("The same wallet appears twice in the member list")]
    DuplicateMember,
    #[msg("Every member quota must be greater than zero")]
    InvalidQuota,
    #[msg("Member quotas do not add up to the target amount")]
    QuotaSumMismatch,
    #[msg("Due date must be in the future")]
    InvalidDueDate,
    #[msg("Recipient is not valid")]
    InvalidRecipient,
    #[msg("Vault name is too long")]
    NameTooLong,
    #[msg("Recurring period is not valid")]
    InvalidPeriod,

    // --- Members / contributions ---------------------------------------------
    #[msg("Signer is not a member of this vault")]
    NotAMember,
    #[msg("Vault is not active")]
    VaultNotActive,

    // --- liberar / reintegrar_excedente --------------------------------------
    #[msg("Vault was already released")]
    AlreadyReleased,
    #[msg("Release conditions are not met yet")]
    ReleaseConditionsNotMet,
    #[msg("Vault has not been released yet")]
    NotReleased,
    #[msg("Member has no surplus to refund")]
    NoSurplus,

    // --- cancelar / reembolsar -----------------------------------------------
    #[msg("Grace period has not ended yet")]
    GracePeriodNotOver,
    #[msg("Pool is complete; the vault cannot be cancelled")]
    PoolComplete,
    #[msg("Vault is not cancelled")]
    NotCancelled,
    #[msg("Member was already refunded")]
    AlreadyRefunded,

    // --- cerrar_boveda / retirar ---------------------------------------------
    #[msg("Vault token account must be empty before closing")]
    VaultNotEmpty,
    #[msg("Insufficient funds in the vault")]
    InsufficientFunds,

    // --- ReglaReparto / repartir_cobro ---------------------------------------
    #[msg("Split percentages must add up to 100% (10000 bps)")]
    InvalidSplitTotal,
    #[msg("A split rule cannot have more than 4 destinations")]
    TooManySplitDestinations,
    #[msg("A split rule needs at least one destination")]
    NoSplitDestinations,
    #[msg("Split destination does not match the rule")]
    SplitDestinationMismatch,
    #[msg("Wrong number of remaining accounts for the split")]
    InvalidRemainingAccounts,

    // --- Politica / ejecutar_ruta --------------------------------------------
    #[msg("A policy cannot have more than 4 allowed destinations")]
    TooManyAllowedDestinations,
    #[msg("Destination is not in the policy allow-list")]
    DestinationNotAllowed,
    #[msg("Amount exceeds the policy limit")]
    AmountExceedsLimit,
    #[msg("Policy does not belong to the payee")]
    PolicyMismatch,

    // --- Acuerdo (SolarExchange) ---------------------------------------------
    #[msg("Agreement is not in the expected state")]
    InvalidAgreementState,
    #[msg("Agreement was already accepted")]
    AgreementAlreadyAccepted,
    #[msg("Agreement has not been accepted")]
    AgreementNotAccepted,
    #[msg("No route has been registered for this agreement")]
    RouteNotRegistered,
    #[msg("Agreement deadline has passed")]
    DeadlineExpired,
    #[msg("Agreement deadline has not passed yet")]
    DeadlineNotReached,
    #[msg("Currency code is not valid")]
    InvalidCurrency,
    #[msg("Route id is too long")]
    RouteIdTooLong,
    #[msg("Delivery destination does not match the registered route")]
    DestinationMismatch,

    // --- proponer_destinatario / aprobar_destinatario ------------------------
    #[msg("There is no pending recipient change")]
    NoPendingRecipientChange,
    #[msg("A recipient change is already pending")]
    RecipientChangeAlreadyPending,
    #[msg("Member already approved this change")]
    AlreadyApproved,
}
