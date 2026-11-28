use anchor_lang::prelude::*;
use anchor_spl::token_interface::Mint;

use crate::{constants::*, errors::SolvexError, state::*};

/// Creates the owner's split rule. Not listed in DOC08; required so `ReglaReparto` can exist.
#[derive(Accounts)]
pub struct CrearRegla<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        init,
        payer = owner,
        space = 8 + ReglaReparto::INIT_SPACE,
        seeds = [REPARTO_SEED, owner.key().as_ref()],
        bump,
    )]
    pub regla: Box<Account<'info, ReglaReparto>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,

    pub system_program: Program<'info, System>,
}

pub fn handler(_ctx: Context<CrearRegla>, _destinos: Vec<DestinoReparto>) -> Result<()> {
    err!(SolvexError::NotImplemented)
}
