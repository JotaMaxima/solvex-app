use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, errors::SolvexError, state::*};

/// Anyone (Railway cron or UI button) pays the recipient when the vault rule is met.
/// Idempotent: switches `estado` to `Liberada` and rejects a second call.
#[derive(Accounts)]
pub struct Liberar<'info> {
    pub ejecutor: Signer<'info>,

    #[account(
        mut,
        seeds = [BOVEDA_SEED, boveda.creador.as_ref(), &boveda.id.to_le_bytes()],
        bump = boveda.bump,
        has_one = mint,
        has_one = destinatario,
    )]
    pub boveda: Box<Account<'info, Boveda>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,

    /// CHECK: only used as the authority of `destinatario_ata`; bound by `has_one`.
    pub destinatario: UncheckedAccount<'info>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = boveda,
        associated_token::token_program = token_program,
    )]
    pub boveda_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = destinatario,
        associated_token::token_program = token_program,
    )]
    pub destinatario_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handler(_ctx: Context<Liberar>) -> Result<()> {
    err!(SolvexError::NotImplemented)
}
