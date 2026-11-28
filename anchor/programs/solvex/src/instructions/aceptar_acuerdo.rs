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

pub fn handler(ctx: Context<AceptarAcuerdo>) -> Result<()> {
    let acuerdo = &mut ctx.accounts.acuerdo;
    require_keys_eq!(ctx.accounts.cobrador.key(), acuerdo.cobrador, SolvexError::Unauthorized);
    match acuerdo.estado {
        EstadoAcuerdo::Creado => {}
        EstadoAcuerdo::Aceptado => return err!(SolvexError::AgreementAlreadyAccepted),
        EstadoAcuerdo::RutaRegistrada => return err!(SolvexError::InvalidAgreementState),
    }
    acuerdo.estado = EstadoAcuerdo::Aceptado;
    Ok(())
}
