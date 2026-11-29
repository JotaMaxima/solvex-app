use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, errors::SolvexError, state::*, utils::transfer_from_vault};

/// Anyone (Railway cron or UI button) pays the recipient when the vault rule is met.
/// Idempotent: switches `estado` to `Liberada` and rejects a second call.
#[derive(Accounts)]
pub struct Liberar<'info> {
    pub ejecutor: Signer<'info>,

    #[account(
        mut,
        seeds = [BOVEDA_SEED, boveda.creador.as_ref(), &boveda.id.to_le_bytes()],
        bump = boveda.bump,
        has_one = mint,
        has_one = destinatario,
    )]
    pub boveda: Box<Account<'info, Boveda>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,

    /// CHECK: only used as the authority of `destinatario_ata`; bound by `has_one`.
    pub destinatario: UncheckedAccount<'info>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = boveda,
        associated_token::token_program = token_program,
    )]
    pub boveda_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = destinatario,
        associated_token::token_program = token_program,
    )]
    pub destinatario_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handler(ctx: Context<Liberar>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let boveda = &ctx.accounts.boveda;

    match boveda.estado {
        EstadoBoveda::Activa => {}
        EstadoBoveda::Liberada => return err!(SolvexError::AlreadyReleased),
        EstadoBoveda::Cancelada => return err!(SolvexError::VaultNotActive),
    }

    match boveda.tipo {
        TipoBoveda::SolarExchange => err!(SolvexError::InvalidVaultType),
        TipoBoveda::SolarVault => {
            require!(
                now >= boveda.vencimiento || boveda.total_aportado >= boveda.monto_meta,
                SolvexError::ReleaseConditionsNotMet
            );
            let amount = ctx.accounts.boveda_ata.amount;
            transfer_from_vault(
                boveda,
                &ctx.accounts.boveda_ata,
                &ctx.accounts.destinatario_ata,
                &ctx.accounts.mint,
                &ctx.accounts.token_program,
                amount,
            )?;
            let boveda = &mut ctx.accounts.boveda;
            boveda.estado = EstadoBoveda::Liberada;
            boveda.total_aportado = 0;
            for m in boveda.miembros.iter_mut() {
                m.aportado = 0;
            }
            Ok(())
        }
        TipoBoveda::SolarSplit => {
            require!(
                now >= boveda.vencimiento && boveda.pool_covered()?,
                SolvexError::ReleaseConditionsNotMet
            );
            let monto = boveda.monto_meta;
            require!(ctx.accounts.boveda_ata.amount >= monto, SolvexError::InsufficientFunds);
            transfer_from_vault(
                boveda,
                &ctx.accounts.boveda_ata,
                &ctx.accounts.destinatario_ata,
                &ctx.accounts.mint,
                &ctx.accounts.token_program,
                monto,
            )?;
            close_period(&mut ctx.accounts.boveda, monto)
        }
    }
}

/// D3/D4: settles every member after paying `monto` and either ends the vault
/// (one-shot) or rolls it to the next period (recurring).
fn close_period(boveda: &mut Boveda, monto: u64) -> Result<()> {
    let recurring = boveda.periodo > 0;

    // Shortfalls become debt; the excess of others covers them first.
    let mut to_cover: u64 = 0;
    let mut dues = Vec::with_capacity(boveda.miembros.len());
    for m in boveda.miembros.iter() {
        let due = m.due()?;
        dues.push(due);
        to_cover = to_cover
            .checked_add(due.saturating_sub(m.aportado))
            .ok_or(SolvexError::MathOverflow)?;
    }

    for (m, due) in boveda.miembros.iter_mut().zip(dues) {
        let shortfall = due.saturating_sub(m.aportado);
        let excess = m.aportado.saturating_sub(due);
        let covered = excess.min(to_cover);
        to_cover -= covered;
        let leftover = excess - covered;

        m.deuda = shortfall;
        if recurring {
            m.saldo_favor = covered.checked_add(leftover).ok_or(SolvexError::MathOverflow)?;
            m.aportado = 0;
        } else {
            m.saldo_favor = covered;
            m.aportado = leftover;
        }
    }

    boveda.total_aportado = boveda
        .total_aportado
        .checked_sub(monto)
        .ok_or(SolvexError::MathOverflow)?;
    if recurring {
        boveda.vencimiento = boveda
            .vencimiento
            .checked_add(boveda.periodo)
            .ok_or(SolvexError::MathOverflow)?;
    } else {
        boveda.estado = EstadoBoveda::Liberada;
    }
    Ok(())
}
