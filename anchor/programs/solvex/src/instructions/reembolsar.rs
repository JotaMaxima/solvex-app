use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, errors::SolvexError, state::*, utils::transfer_from_vault};

/// Anyone, on a cancelled vault: returns to one member what they contributed plus any carried credit (D7).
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
    // D7: this period's contribution plus the credit carried from earlier periods, minus the
    // member's own debt, and never more than the vault still holds. A defaulter's debt is
    // not backed by tokens and the program cannot force payment (DOC03 S21), so the credit
    // others extended to them can only be paid while tokens remain.
    let entitled = member
        .aportado
        .checked_add(member.saldo_favor)
        .ok_or(SolvexError::MathOverflow)?
        .saturating_sub(member.deuda);
    let monto = entitled.min(boveda.total_aportado);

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
    member.saldo_favor = 0;
    member.deuda = 0;
    member.reintegrado = true;
    Ok(())
}
