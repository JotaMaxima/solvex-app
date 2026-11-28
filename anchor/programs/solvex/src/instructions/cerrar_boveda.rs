use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, errors::SolvexError, state::*};

/// Creator closes an empty vault: USDC ATA (via CPI in the handler), `Politica` and `Boveda`.
/// All rent goes back to the creator.
#[derive(Accounts)]
pub struct CerrarBoveda<'info> {
    #[account(mut)]
    pub creador: Signer<'info>,

    #[account(
        mut,
        seeds = [BOVEDA_SEED, creador.key().as_ref(), &boveda.id.to_le_bytes()],
        bump = boveda.bump,
        has_one = creador,
        has_one = mint,
        close = creador,
    )]
    pub boveda: Box<Account<'info, Boveda>>,

    #[account(
        mut,
        seeds = [POLITICA_SEED, boveda.key().as_ref()],
        bump = politica.bump,
        has_one = boveda,
        close = creador,
    )]
    pub politica: Box<Account<'info, Politica>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = boveda,
        associated_token::token_program = token_program,
    )]
    pub boveda_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handler(_ctx: Context<CerrarBoveda>) -> Result<()> {
    err!(SolvexError::NotImplemented)
}
