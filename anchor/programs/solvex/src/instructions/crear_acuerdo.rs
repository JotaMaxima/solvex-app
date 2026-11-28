use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, errors::SolvexError, state::*};

#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, Debug)]
pub struct CrearAcuerdoArgs {
    /// Payer-chosen id; part of the `Acuerdo` seeds.
    pub id: u64,
    /// Amount deposited into escrow, in token base units.
    pub monto: u64,
    pub moneda_origen: String,
    pub moneda_destino: String,
    /// Deadline (unix timestamp) for `confirmar_entrega`.
    pub plazo: i64,
}

/// Payer creates the agreement and funds the escrow in the same transaction.
/// The payer pays the rent of `Acuerdo` and its escrow ATA.
#[derive(Accounts)]
#[instruction(args: CrearAcuerdoArgs)]
pub struct CrearAcuerdo<'info> {
    #[account(mut)]
    pub pagador: Signer<'info>,

    /// CHECK: payee wallet; it must sign `aceptar_acuerdo` and `confirmar_entrega`.
    pub cobrador: UncheckedAccount<'info>,

    /// Payee SolarExchange vault that owns the agent policy.
    #[account(
        seeds = [BOVEDA_SEED, boveda.creador.as_ref(), &boveda.id.to_le_bytes()],
        bump = boveda.bump,
        constraint = boveda.creador == cobrador.key() @ SolvexError::PolicyMismatch,
    )]
    pub boveda: Box<Account<'info, Boveda>>,

    #[account(
        seeds = [POLITICA_SEED, boveda.key().as_ref()],
        bump = politica.bump,
        has_one = boveda,
    )]
    pub politica: Box<Account<'info, Politica>>,

    #[account(
        init,
        payer = pagador,
        space = 8 + Acuerdo::INIT_SPACE,
        seeds = [ACUERDO_SEED, pagador.key().as_ref(), &args.id.to_le_bytes()],
        bump,
    )]
    pub acuerdo: Box<Account<'info, Acuerdo>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = pagador,
        token::token_program = token_program,
    )]
    pub pagador_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        init,
        payer = pagador,
        associated_token::mint = mint,
        associated_token::authority = acuerdo,
        associated_token::token_program = token_program,
    )]
    pub escrow_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn handler(_ctx: Context<CrearAcuerdo>, _args: CrearAcuerdoArgs) -> Result<()> {
    err!(SolvexError::NotImplemented)
}
