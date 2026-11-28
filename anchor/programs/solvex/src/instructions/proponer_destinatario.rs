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

pub fn handler(ctx: Context<ProponerDestinatario>, nuevo_destinatario: Pubkey) -> Result<()> {
    let boveda = &mut ctx.accounts.boveda;
    let idx = boveda
        .member_index(&ctx.accounts.miembro.key())
        .ok_or(SolvexError::NotAMember)?;
    require!(boveda.estado == EstadoBoveda::Activa, SolvexError::VaultNotActive);
    require!(
        boveda.destinatario_propuesto.is_none(),
        SolvexError::RecipientChangeAlreadyPending
    );
    require!(
        nuevo_destinatario != Pubkey::default() && nuevo_destinatario != boveda.destinatario,
        SolvexError::InvalidRecipient
    );

    for m in boveda.miembros.iter_mut() {
        m.aprobo_destinatario = false;
    }
    boveda.miembros[idx].aprobo_destinatario = true;
    boveda.destinatario_propuesto = Some(nuevo_destinatario);
    boveda.apply_recipient_if_unanimous();
    Ok(())
}
