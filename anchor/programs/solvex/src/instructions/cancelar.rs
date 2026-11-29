use anchor_lang::prelude::*;

use crate::{constants::*, errors::SolvexError, state::*};

/// Any member (SolarSplit) cancels once `vencimiento + dias_gracia` passed with an incomplete pool.
#[derive(Accounts)]
pub struct Cancelar<'info> {
    /// Membership is validated against `boveda.miembros` in the handler.
    pub miembro: Signer<'info>,

    #[account(
        mut,
        seeds = [BOVEDA_SEED, boveda.creador.as_ref(), &boveda.id.to_le_bytes()],
        bump = boveda.bump,
    )]
    pub boveda: Box<Account<'info, Boveda>>,
}

pub fn handler(ctx: Context<Cancelar>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let boveda = &mut ctx.accounts.boveda;

    require!(boveda.tipo == TipoBoveda::SolarSplit, SolvexError::InvalidVaultType);
    require!(
        boveda.member_index(&ctx.accounts.miembro.key()).is_some(),
        SolvexError::NotAMember
    );
    require!(boveda.estado == EstadoBoveda::Activa, SolvexError::VaultNotActive);

    let grace = i64::from(boveda.dias_gracia)
        .checked_mul(SEGUNDOS_POR_DIA)
        .ok_or(SolvexError::MathOverflow)?;
    let deadline = boveda.vencimiento.checked_add(grace).ok_or(SolvexError::MathOverflow)?;
    require!(now > deadline, SolvexError::GracePeriodNotOver);
    require!(!boveda.pool_covered()?, SolvexError::PoolComplete);

    boveda.estado = EstadoBoveda::Cancelada;
    Ok(())
}
