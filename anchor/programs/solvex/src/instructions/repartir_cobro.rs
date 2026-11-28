use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, errors::SolvexError, state::*};

/// Splits an incoming payment from the owner's token account across the rule destinations.
///
/// `remaining_accounts`: for each `regla.destinos[i]`, in order, the writable token
/// account of that destination. When the destination is a `Boveda`, its writable
/// `Boveda` account follows its token account so its accounting can be updated.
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

pub fn handler(_ctx: Context<RepartirCobro>, _monto: u64) -> Result<()> {
    err!(SolvexError::NotImplemented)
}
