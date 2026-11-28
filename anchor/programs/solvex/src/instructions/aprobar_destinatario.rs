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

pub fn handler(ctx: Context<AprobarDestinatario>) -> Result<()> {
    let boveda = &mut ctx.accounts.boveda;
    let idx = boveda
        .member_index(&ctx.accounts.miembro.key())
        .ok_or(SolvexError::NotAMember)?;
    require!(
        boveda.destinatario_propuesto.is_some(),
        SolvexError::NoPendingRecipientChange
    );
    require!(
        !boveda.miembros[idx].aprobo_destinatario,
        SolvexError::AlreadyApproved
    );

    boveda.miembros[idx].aprobo_destinatario = true;
    boveda.apply_recipient_if_unanimous();
    Ok(())
}
