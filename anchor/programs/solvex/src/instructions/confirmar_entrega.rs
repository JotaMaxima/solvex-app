use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{
    constants::*,
    errors::SolvexError,
    state::*,
    utils::{close_escrow, distribute_split, transfer_from_escrow},
};

/// Only the payee (`acuerdo.cobrador`), before `acuerdo.plazo`.
/// The ONLY instruction that moves escrow funds: sends them to the destination registered by
/// `ejecutar_ruta` and, when `regla` is present, splits them in the same transaction.
/// Closes the escrow ATA (CPI in the handler) and `Acuerdo`; rent goes back to the payer.
///
/// `remaining_accounts`: same layout as `repartir_cobro`, only when `regla` is present.
#[derive(Accounts)]
pub struct ConfirmarEntrega<'info> {
    pub cobrador: Signer<'info>,

    /// Receives the rent of `Acuerdo` and the escrow ATA.
    #[account(mut)]
    pub pagador: SystemAccount<'info>,

    #[account(
        mut,
        seeds = [ACUERDO_SEED, pagador.key().as_ref(), &acuerdo.id.to_le_bytes()],
        bump = acuerdo.bump,
        has_one = cobrador,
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

    /// CHECK: must equal `acuerdo.destino`; validated in the handler.
    pub destino: UncheckedAccount<'info>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = destino,
        associated_token::token_program = token_program,
    )]
    pub destino_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    /// Payee split rule, if any.
    #[account(
        seeds = [REPARTO_SEED, cobrador.key().as_ref()],
        bump,
    )]
    pub regla: Option<Box<Account<'info, ReglaReparto>>>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handler<'info>(ctx: Context<'info, ConfirmarEntrega<'info>>) -> Result<()> {
    let acuerdo = &ctx.accounts.acuerdo;
    require_keys_eq!(ctx.accounts.cobrador.key(), acuerdo.cobrador, SolvexError::Unauthorized);
    require!(acuerdo.estado == EstadoAcuerdo::RutaRegistrada, SolvexError::RouteNotRegistered);
    require!(Clock::get()?.unix_timestamp <= acuerdo.plazo, SolvexError::DeadlineExpired);
    require!(
        acuerdo.destino == Some(ctx.accounts.destino.key()),
        SolvexError::DestinationMismatch
    );

    let monto = ctx.accounts.escrow_ata.amount;
    if let Some(regla) = ctx.accounts.regla.as_ref() {
        // The payee's rule takes the whole escrow instead of the registered destination
        // (which is still validated above). Same split as `repartir_cobro`.
        let id = acuerdo.id.to_le_bytes();
        let bump = [acuerdo.bump];
        let seeds: &[&[u8]] = &[ACUERDO_SEED, acuerdo.pagador.as_ref(), &id, &bump];
        if monto > 0 {
            distribute_split(
                regla,
                &ctx.accounts.cobrador.key(),
                ctx.remaining_accounts,
                monto,
                &ctx.accounts.escrow_ata.to_account_info(),
                &acuerdo.to_account_info(),
                &[seeds],
                &ctx.accounts.mint,
                &ctx.accounts.token_program,
            )?;
        }
    } else if monto > 0 {
        transfer_from_escrow(
            acuerdo,
            &ctx.accounts.escrow_ata,
            &ctx.accounts.destino_ata,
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
