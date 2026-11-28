use anchor_lang::prelude::*;

/// Lifecycle of a SolarExchange agreement while it is open.
/// The account is closed on `confirmar_entrega` or `reembolsar_acuerdo`.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum EstadoAcuerdo {
    /// Created and funded by the payer; waiting for the payee.
    Creado,
    /// Accepted by the payee; waiting for the agent route.
    Aceptado,
    /// Route registered by the agent; waiting for `confirmar_entrega`.
    RutaRegistrada,
}

/// Cross-border payment agreement (SolarExchange).
/// PDA: `["acuerdo", pagador, id.to_le_bytes()]`. Funds sit in the ATA of this PDA (escrow).
#[account]
#[derive(InitSpace)]
pub struct Acuerdo {
    pub pagador: Pubkey,
    pub cobrador: Pubkey,
    pub id: u64,
    /// Token held in escrow (USDC or EURC).
    pub mint: Pubkey,
    /// Amount in escrow, in token base units.
    pub monto: u64,
    #[max_len(8)]
    pub moneda_origen: String,
    #[max_len(8)]
    pub moneda_destino: String,
    /// Payee `Politica` that limits what the agent can register.
    pub politica: Pubkey,
    /// Route chosen by the agent (catalog id). Empty until `ejecutar_ruta`.
    #[max_len(32)]
    pub ruta_id: String,
    /// Where `confirmar_entrega` sends the funds. Set by `ejecutar_ruta`.
    pub destino: Option<Pubkey>,
    /// Deadline (unix timestamp). After it, `reembolsar_acuerdo` refunds the payer.
    pub plazo: i64,
    pub estado: EstadoAcuerdo,
    pub bump: u8,
}
