use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, errors::SolvexError, state::*, utils::transfer_from_vault};

/// Owner of a SolarVault withdraws instantly.
#[derive(Accounts)]
pub struct Retirar<'info> {
    pub creador: Signer<'info>,

    #[account(
        mut,
        seeds = [BOVEDA_SEED, creador.key().as_ref(), &boveda.id.to_le_bytes()],
        bump = boveda.bump,
        has_one = creador,
        has_one = mint,
    )]
    pub boveda: Box<Account<'info, Boveda>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = boveda,
        associated_token::token_program = token_program,
    )]
    pub boveda_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = creador,
        token::token_program = token_program,
    )]
    pub creador_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handler(ctx: Context<Retirar>, monto: u64) -> Result<()> {
    let boveda = &ctx.accounts.boveda;
    require!(boveda.tipo == TipoBoveda::SolarVault, SolvexError::InvalidVaultType);
    require_keys_eq!(ctx.accounts.creador.key(), boveda.creador, SolvexError::Unauthorized);
    require!(boveda.estado == EstadoBoveda::Activa, SolvexError::VaultNotActive);
    require!(monto > 0, SolvexError::InvalidAmount);
    require!(monto <= ctx.accounts.boveda_ata.amount, SolvexError::InsufficientFunds);
    let idx = boveda
        .member_index(&ctx.accounts.creador.key())
        .ok_or(SolvexError::NotAMember)?;

    transfer_from_vault(
        boveda,
        &ctx.accounts.boveda_ata,
        &ctx.accounts.creador_ata,
        &ctx.accounts.mint,
        &ctx.accounts.token_program,
        monto,
    )?;

    let boveda = &mut ctx.accounts.boveda;
    boveda.total_aportado = boveda
        .total_aportado
        .checked_sub(monto)
        .ok_or(SolvexError::MathOverflow)?;
    let member = &mut boveda.miembros[idx];
    member.aportado = member.aportado.checked_sub(monto).ok_or(SolvexError::MathOverflow)?;
    Ok(())
}
