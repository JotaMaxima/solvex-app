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

pub fn handler(ctx: Context<CrearRegla>, destinos: Vec<DestinoReparto>) -> Result<()> {
    require!(!destinos.is_empty(), SolvexError::NoSplitDestinations);
    require!(
        destinos.len() <= MAX_DESTINOS_REPARTO as usize,
        SolvexError::TooManySplitDestinations
    );

    let mut total: u32 = 0;
    for (i, d) in destinos.iter().enumerate() {
        require!(d.bps > 0, SolvexError::InvalidSplitTotal);
        require!(d.destino != Pubkey::default(), SolvexError::InvalidRecipient);
        require!(
            !destinos[..i].iter().any(|prev| prev.destino == d.destino),
            SolvexError::SplitDestinationMismatch
        );
        total = total.checked_add(d.bps as u32).ok_or(SolvexError::MathOverflow)?;
    }
    require!(total == BPS_TOTAL as u32, SolvexError::InvalidSplitTotal);

    let regla = &mut ctx.accounts.regla;
    regla.owner = ctx.accounts.owner.key();
    regla.mint = ctx.accounts.mint.key();
    regla.destinos = destinos;
    regla.bump = ctx.bumps.regla;
    Ok(())
}
