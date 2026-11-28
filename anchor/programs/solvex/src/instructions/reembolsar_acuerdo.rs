use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{
    constants::*,
    errors::SolvexError,
    state::*,
    utils::{close_escrow, transfer_from_escrow},
};

/// Anyone, after `acuerdo.plazo` without `confirmar_entrega`: the whole escrow goes back
/// to the payer. Closes the escrow ATA (CPI in the handler) and `Acuerdo`.
/// Split from `reembolsar` because the accounts differ (agreement vs. group vault).
#[derive(Accounts)]
pub struct ReembolsarAcuerdo<'info> {
    pub ejecutor: Signer<'info>,

    #[account(mut)]
    pub pagador: SystemAccount<'info>,

    #[account(
        mut,
        seeds = [ACUERDO_SEED, pagador.key().as_ref(), &acuerdo.id.to_le_bytes()],
        bump = acuerdo.bump,
        has_one = pagador,
        has_one = mint,
        close = pagador,
    )]
    pub acuerdo: Box<Account<'info, Acuerdo>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = acuerdo,
        associated_token::token_program = token_program,
    )]
    pub escrow_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = pagador,
        associated_token::token_program = token_program,
    )]
    pub pagador_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handler(ctx: Context<ReembolsarAcuerdo>) -> Result<()> {
    let acuerdo = &ctx.accounts.acuerdo;
    require!(Clock::get()?.unix_timestamp > acuerdo.plazo, SolvexError::DeadlineNotReached);

    let monto = ctx.accounts.escrow_ata.amount;
    if monto > 0 {
        transfer_from_escrow(
            acuerdo,
            &ctx.accounts.escrow_ata,
            &ctx.accounts.pagador_ata,
            &ctx.accounts.mint,
            &ctx.accounts.token_program,
            monto,
        )?;
    }
    close_escrow(
        acuerdo,
        &ctx.accounts.escrow_ata,
        &ctx.accounts.pagador.to_account_info(),
        &ctx.accounts.token_program,
    )
}
