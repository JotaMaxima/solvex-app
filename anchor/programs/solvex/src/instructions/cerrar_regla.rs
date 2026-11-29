use anchor_lang::prelude::*;

use crate::{constants::*, errors::SolvexError, state::*};

/// Rule owner closes `ReglaReparto` and gets the rent back.
#[derive(Accounts)]
pub struct CerrarRegla<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        mut,
        seeds = [REPARTO_SEED, owner.key().as_ref()],
        bump = regla.bump,
        has_one = owner,
        close = owner,
    )]
    pub regla: Box<Account<'info, ReglaReparto>>,
}

pub fn handler(ctx: Context<CerrarRegla>) -> Result<()> {
    require_keys_eq!(ctx.accounts.owner.key(), ctx.accounts.regla.owner, SolvexError::Unauthorized);
    Ok(())
}
