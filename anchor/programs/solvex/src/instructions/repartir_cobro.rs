use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, errors::SolvexError, state::*, utils::distribute_split};

/// Splits an incoming payment from the owner's token account across the rule destinations.
///
/// `remaining_accounts`: for each `regla.destinos[i]`, in order, the destination `Boveda`
/// followed by its token account (the ATA of that `Boveda`), both writable. Destinations
/// are vaults only: a plain wallet destination is not supported in this version (D5).
#[derive(Accounts)]
pub struct RepartirCobro<'info> {
    pub owner: Signer<'info>,

    #[account(
        seeds = [REPARTO_SEED, owner.key().as_ref()],
        bump = regla.bump,
        has_one = owner,
        has_one = mint,
    )]
    pub regla: Box<Account<'info, ReglaReparto>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = owner,
        token::token_program = token_program,
    )]
    pub owner_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handler<'info>(ctx: Context<'info, RepartirCobro<'info>>, monto: u64) -> Result<()> {
    require!(monto > 0, SolvexError::InvalidAmount);
    require!(ctx.accounts.owner_ata.amount >= monto, SolvexError::InsufficientFunds);

    distribute_split(
        &ctx.accounts.regla,
        &ctx.accounts.owner.key(),
        ctx.remaining_accounts,
        monto,
        &ctx.accounts.owner_ata.to_account_info(),
        &ctx.accounts.owner.to_account_info(),
        &[],
        &ctx.accounts.mint,
        &ctx.accounts.token_program,
    )
}
