use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, errors::SolvexError, state::*};

/// Owner of a SolarVault withdraws instantly.
#[derive(Accounts)]
pub struct Retirar<'info> {
    pub creador: Signer<'info>,

    #[account(
        mut,
        seeds = [BOVEDA_SEED, creador.key().as_ref(), &boveda.id.to_le_bytes()],
        bump = boveda.bump,
        has_one = creador,
        has_one = mint,
    )]
    pub boveda: Box<Account<'info, Boveda>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = boveda,
        associated_token::token_program = token_program,
    )]
    pub boveda_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = creador,
        token::token_program = token_program,
    )]
    pub creador_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handler(_ctx: Context<Retirar>, _monto: u64) -> Result<()> {
    err!(SolvexError::NotImplemented)
}
