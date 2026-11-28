use anchor_lang::prelude::*;

use crate::{constants::*, errors::SolvexError, state::*};

/// A member proposes a new recipient. The proposer counts as the first approval.
#[derive(Accounts)]
pub struct ProponerDestinatario<'info> {
    /// Membership is validated against `boveda.miembros` in the handler.
    pub miembro: Signer<'info>,

    #[account(
        mut,
        seeds = [BOVEDA_SEED, boveda.creador.as_ref(), &boveda.id.to_le_bytes()],
        bump = boveda.bump,
    )]
    pub boveda: Box<Account<'info, Boveda>>,
}

pub fn handler(_ctx: Context<ProponerDestinatario>, _nuevo_destinatario: Pubkey) -> Result<()> {
    err!(SolvexError::NotImplemented)
}
