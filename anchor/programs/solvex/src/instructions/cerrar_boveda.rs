use anchor_lang::prelude::*;
use anchor_spl::token_interface::{close_account, CloseAccount, Mint, TokenAccount, TokenInterface};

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

pub fn handler(ctx: Context<CerrarBoveda>) -> Result<()> {
    let boveda = &ctx.accounts.boveda;
    require_keys_eq!(ctx.accounts.creador.key(), boveda.creador, SolvexError::Unauthorized);
    require!(ctx.accounts.boveda_ata.amount == 0, SolvexError::VaultNotEmpty);
    // An empty ATA is not enough: no member may still have a claim on the books.
    require!(
        boveda.total_aportado == 0 && boveda.miembros.iter().all(|m| m.aportado == 0),
        SolvexError::VaultNotEmpty
    );

    let id = boveda.id.to_le_bytes();
    let bump = [boveda.bump];
    let seeds: &[&[u8]] = &[BOVEDA_SEED, boveda.creador.as_ref(), &id, &bump];
    close_account(CpiContext::new_with_signer(
        ctx.accounts.token_program.key(),
        CloseAccount {
            account: ctx.accounts.boveda_ata.to_account_info(),
            destination: ctx.accounts.creador.to_account_info(),
            authority: ctx.accounts.boveda.to_account_info(),
        },
        &[seeds],
    ))
    // `Politica` and `Boveda` are closed to the creator by their `close` constraints.
}
