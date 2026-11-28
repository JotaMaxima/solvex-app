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

pub fn handler(ctx: Context<EjecutarRuta>, ruta_id: String, destino: Pubkey) -> Result<()> {
    let politica = &ctx.accounts.politica;
    require_keys_eq!(ctx.accounts.agente.key(), politica.agente, SolvexError::Unauthorized);
    let acuerdo = &mut ctx.accounts.acuerdo;
    require!(acuerdo.estado == EstadoAcuerdo::Aceptado, SolvexError::AgreementNotAccepted);
    require!(Clock::get()?.unix_timestamp <= acuerdo.plazo, SolvexError::DeadlineExpired);
    require!(ruta_id.len() <= MAX_RUTA_ID_LEN as usize, SolvexError::RouteIdTooLong);
    require!(
        politica.destinos_permitidos.contains(&destino),
        SolvexError::DestinationNotAllowed
    );
    require!(
        politica.monto_maximo == 0 || acuerdo.monto <= politica.monto_maximo,
        SolvexError::AmountExceedsLimit
    );

    // Registers the route only: the escrow is untouched until `confirmar_entrega`.
    acuerdo.ruta_id = ruta_id;
    acuerdo.destino = Some(destino);
    acuerdo.estado = EstadoAcuerdo::RutaRegistrada;
    Ok(())
}
