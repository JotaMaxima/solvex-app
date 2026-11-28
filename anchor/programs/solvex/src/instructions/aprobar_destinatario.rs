use anchor_lang::prelude::*;

use crate::{constants::*, errors::SolvexError, state::*};

/// A member approves the pending recipient. It applies only when ALL members approved.
#[derive(Accounts)]
pub struct AprobarDestinatario<'info> {
    /// Membership is validated against `boveda.miembros` in the handler.
    pub miembro: Signer<'info>,

    #[account(
        mut,
        seeds = [BOVEDA_SEED, boveda.creador.as_ref(), &boveda.id.to_le_bytes()],
        bump = boveda.bump,
    )]
    pub boveda: Box<Account<'info, Boveda>>,
}

pub fn handler(_ctx: Context<AprobarDestinatario>) -> Result<()> {
    err!(SolvexError::NotImplemented)
}
