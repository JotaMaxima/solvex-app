use anchor_lang::prelude::*;

use crate::{constants::*, errors::SolvexError, state::*};

/// Any member (SolarSplit) cancels once `vencimiento + dias_gracia` passed with an incomplete pool.
#[derive(Accounts)]
pub struct Cancelar<'info> {
    /// Membership is validated against `boveda.miembros` in the handler.
    pub miembro: Signer<'info>,

    #[account(
        mut,
        seeds = [BOVEDA_SEED, boveda.creador.as_ref(), &boveda.id.to_le_bytes()],
        bump = boveda.bump,
    )]
    pub boveda: Box<Account<'info, Boveda>>,
}

pub fn handler(_ctx: Context<Cancelar>) -> Result<()> {
    err!(SolvexError::NotImplemented)
}
