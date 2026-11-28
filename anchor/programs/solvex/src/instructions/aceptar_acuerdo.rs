use anchor_lang::prelude::*;

use crate::{constants::*, errors::SolvexError, state::*};

/// Payee accepts the agreement. Together with `crear_acuerdo`, both parties have signed.
#[derive(Accounts)]
pub struct AceptarAcuerdo<'info> {
    pub cobrador: Signer<'info>,

    #[account(
        mut,
        seeds = [ACUERDO_SEED, acuerdo.pagador.as_ref(), &acuerdo.id.to_le_bytes()],
        bump = acuerdo.bump,
        has_one = cobrador,
    )]
    pub acuerdo: Box<Account<'info, Acuerdo>>,
}

pub fn handler(_ctx: Context<AceptarAcuerdo>) -> Result<()> {
    err!(SolvexError::NotImplemented)
}
