use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, errors::SolvexError, state::*};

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

pub fn handler(_ctx: Context<ConfirmarEntrega>) -> Result<()> {
    err!(SolvexError::NotImplemented)
}
