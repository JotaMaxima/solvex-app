use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, errors::SolvexError, state::*};

/// Anyone, on a cancelled vault: returns to one member exactly what they contributed.
/// One member per instruction. The SolarExchange refund is `reembolsar_acuerdo`.
#[derive(Accounts)]
pub struct Reembolsar<'info> {
    pub ejecutor: Signer<'info>,

    #[account(
        mut,
        seeds = [BOVEDA_SEED, boveda.creador.as_ref(), &boveda.id.to_le_bytes()],
        bump = boveda.bump,
        has_one = mint,
    )]
    pub boveda: Box<Account<'info, Boveda>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,

    /// CHECK: membership is validated against `boveda.miembros` in the handler.
    pub miembro: UncheckedAccount<'info>,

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
        associated_token::authority = miembro,
        associated_token::token_program = token_program,
    )]
    pub miembro_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handler(_ctx: Context<Reembolsar>) -> Result<()> {
    err!(SolvexError::NotImplemented)
}
