use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, errors::SolvexError, state::*, utils::transfer_from_vault};

/// Anyone, on a cancelled vault: returns to one member exactly what they contributed.
/// One member per instruction. The SolarExchange refund is `reembolsar_acuerdo`.
#[derive(Accounts)]
pub struct Reembolsar<'info> {
    pub ejecutor: Signer<'info>,

    #[account(
        mut,
        seeds = [BOVEDA_SEED, boveda.creador.as_ref(), &boveda.id.to_le_bytes()],
        bump = boveda.bump,
        has_one = mint,
    )]
    pub boveda: Box<Account<'info, Boveda>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,

    /// CHECK: membership is validated against `boveda.miembros` in the handler.
    pub miembro: UncheckedAccount<'info>,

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
        associated_token::authority = miembro,
        associated_token::token_program = token_program,
    )]
    pub miembro_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handler(ctx: Context<Reembolsar>) -> Result<()> {
    let boveda = &ctx.accounts.boveda;
    require!(boveda.estado == EstadoBoveda::Cancelada, SolvexError::NotCancelled);
    let idx = boveda
        .member_index(&ctx.accounts.miembro.key())
        .ok_or(SolvexError::NotAMember)?;
    let member = &boveda.miembros[idx];
    require!(!member.reintegrado, SolvexError::AlreadyRefunded);
    let monto = member.aportado;

    if monto > 0 {
        transfer_from_vault(
            boveda,
            &ctx.accounts.boveda_ata,
            &ctx.accounts.miembro_ata,
            &ctx.accounts.mint,
            &ctx.accounts.token_program,
            monto,
        )?;
    }

    let boveda = &mut ctx.accounts.boveda;
    boveda.total_aportado = boveda
        .total_aportado
        .checked_sub(monto)
        .ok_or(SolvexError::MathOverflow)?;
    let member = &mut boveda.miembros[idx];
    member.aportado = 0;
    member.reintegrado = true;
    Ok(())
}
