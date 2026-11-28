use anchor_lang::prelude::*;

/// Limits the program enforces on the AI agent. PDA: `["politica", boveda]`.
#[account]
#[derive(InitSpace)]
pub struct Politica {
    pub boveda: Pubkey,
    /// The only key allowed to call `ejecutar_ruta`.
    pub agente: Pubkey,
    /// Destinations the agent may register (payee wallet or provider deposit address).
    #[max_len(4)]
    pub destinos_permitidos: Vec<Pubkey>,
    /// Maximum amount per agreement, in token base units.
    pub monto_maximo: u64,
    pub bump: u8,
}
