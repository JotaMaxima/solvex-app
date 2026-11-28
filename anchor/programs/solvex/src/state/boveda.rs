use anchor_lang::prelude::*;

/// Which of the three Solvex modules a vault belongs to.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum TipoBoveda {
    /// Personal savings goal. Single member (the creator), instant withdraw.
    SolarVault,
    /// Group pool that pays a fixed recipient at the due date.
    SolarSplit,
    /// Payee profile for cross-border payments; holds the agent `Politica`.
    SolarExchange,
}

/// Lifecycle of a vault. `liberar` and `cancelar` are one-way transitions.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum EstadoBoveda {
    Activa,
    Liberada,
    Cancelada,
}

/// What happens to what a member paid on top of their quota (SolarSplit).
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum ModoExcedente {
    /// `reintegrar_excedente` sends the surplus back to the member.
    Reintegrar,
    /// The surplus stays as `saldo_favor` and is discounted from the next quota.
    SaldoFavor,
}

/// One member of a vault. Members live inside `Boveda`; there is no separate account.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, InitSpace, Debug)]
pub struct Miembro {
    pub wallet: Pubkey,
    /// Quota for the current period, in USDC base units.
    pub cuota: u64,
    /// Accumulated contribution for the current period, in USDC base units.
    pub aportado: u64,
    /// Debt carried to the next period when others covered this member.
    pub deuda: u64,
    /// Credit carried to the next period when this member covered others.
    pub saldo_favor: u64,
    /// Approval of the pending `Boveda.destinatario_propuesto`.
    pub aprobo_destinatario: bool,
    /// Set once the member got their surplus or refund back (idempotency guard).
    pub reintegrado: bool,
}

/// Input for each member in `crear_boveda`.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, Debug)]
pub struct NuevoMiembro {
    pub wallet: Pubkey,
    pub cuota: u64,
}

/// A programmable vault. PDA: `["boveda", creador, id.to_le_bytes()]`.
/// Its USDC lives in the ATA of this PDA; only the program can move it.
#[account]
#[derive(InitSpace)]
pub struct Boveda {
    pub creador: Pubkey,
    pub id: u64,
    pub tipo: TipoBoveda,
    pub estado: EstadoBoveda,
    #[max_len(32)]
    pub nombre: String,
    /// Token mint held by the vault (USDC).
    pub mint: Pubkey,
    /// Who gets paid on `liberar`. For SolarVault it is the creator.
    pub destinatario: Pubkey,
    /// Target amount in USDC base units (pool total or savings goal).
    pub monto_meta: u64,
    /// Due date / goal date as a unix timestamp.
    pub vencimiento: i64,
    pub dias_gracia: u16,
    /// Recurring period in seconds. `0` means the vault is not recurring.
    pub periodo: i64,
    pub modo_excedente: ModoExcedente,
    /// Sum of every member `aportado` for the current period.
    pub total_aportado: u64,
    #[max_len(10)]
    pub miembros: Vec<Miembro>,
    /// Pending recipient change; applies only when every member approves.
    pub destinatario_propuesto: Option<Pubkey>,
    pub bump: u8,
}
