use anchor_lang::prelude::*;

use crate::{constants::*, errors::SolvexError, state::*};

/// Only the agent (`politica.agente`). Records the route in `Acuerdo`; it does NOT move funds.
/// The handler checks `destino` is in `politica.destinos_permitidos` and
/// `acuerdo.monto <= politica.monto_maximo`.
#[derive(Accounts)]
pub struct EjecutarRuta<'info> {
    pub agente: Signer<'info>,

    #[account(
        seeds = [POLITICA_SEED, politica.boveda.as_ref()],
        bump = politica.bump,
        has_one = agente,
    )]
    pub politica: Box<Account<'info, Politica>>,

    #[account(
        mut,
        seeds = [ACUERDO_SEED, acuerdo.pagador.as_ref(), &acuerdo.id.to_le_bytes()],
        bump = acuerdo.bump,
        has_one = politica,
    )]
    pub acuerdo: Box<Account<'info, Acuerdo>>,
}

pub fn handler(_ctx: Context<EjecutarRuta>, _ruta_id: String, _destino: Pubkey) -> Result<()> {
    err!(SolvexError::NotImplemented)
}
