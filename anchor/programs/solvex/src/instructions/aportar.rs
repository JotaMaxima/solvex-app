use anchor_lang::prelude::*;
use anchor_spl::token_interface::{transfer_checked, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::{constants::*, errors::SolvexError, state::*};

/// A member deposits USDC into the vault (in one or several parts).
#[derive(Accounts)]
pub struct Aportar<'info> {
    pub miembro: Signer<'info>,

    #[account(
        mut,
        seeds = [BOVEDA_SEED, boveda.creador.as_ref(), &boveda.id.to_le_bytes()],
        bump = boveda.bump,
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
        token::authority = miembro,
        token::token_program = token_program,
    )]
    pub miembro_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handler(ctx: Context<Aportar>, monto: u64) -> Result<()> {
    require!(monto > 0, SolvexError::InvalidAmount);

    let boveda = &mut ctx.accounts.boveda;
    require!(boveda.estado == EstadoBoveda::Activa, SolvexError::VaultNotActive);
    require!(boveda.tipo != TipoBoveda::SolarExchange, SolvexError::InvalidVaultType);
    let idx = boveda
        .member_index(&ctx.accounts.miembro.key())
        .ok_or(SolvexError::NotAMember)?;

    transfer_checked(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.miembro_ata.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.boveda_ata.to_account_info(),
                authority: ctx.accounts.miembro.to_account_info(),
            },
        ),
        monto,
        ctx.accounts.mint.decimals,
    )?;

    let miembro = &mut boveda.miembros[idx];
    miembro.aportado = miembro.aportado.checked_add(monto).ok_or(SolvexError::MathOverflow)?;
    boveda.total_aportado = boveda
        .total_aportado
        .checked_add(monto)
        .ok_or(SolvexError::MathOverflow)?;
    Ok(())
}
