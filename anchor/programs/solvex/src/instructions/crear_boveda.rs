use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, errors::SolvexError, state::*};

#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, Debug)]
pub struct CrearBovedaArgs {
    /// Creator-chosen id; part of the `Boveda` seeds.
    pub id: u64,
    pub tipo: TipoBoveda,
    pub nombre: String,
    pub destinatario: Pubkey,
    pub monto_meta: u64,
    pub vencimiento: i64,
    pub dias_gracia: u16,
    /// Recurring period in seconds; `0` = not recurring.
    pub periodo: i64,
    pub modo_excedente: ModoExcedente,
    /// Up to 10 members. SolarVault: exactly the creator.
    pub miembros: Vec<NuevoMiembro>,
    /// `Politica.agente`. Use the default pubkey when the vault has no agent.
    pub agente: Pubkey,
    /// `Politica.destinos_permitidos` (max 4).
    pub destinos_permitidos: Vec<Pubkey>,
    /// `Politica.monto_maximo`.
    pub monto_maximo: u64,
}

/// Creates `Boveda`, its `Politica` and the vault USDC ATA. The creator pays all rent.
#[derive(Accounts)]
#[instruction(args: CrearBovedaArgs)]
pub struct CrearBoveda<'info> {
    #[account(mut)]
    pub creador: Signer<'info>,

    #[account(
        init,
        payer = creador,
        space = 8 + Boveda::INIT_SPACE,
        seeds = [BOVEDA_SEED, creador.key().as_ref(), &args.id.to_le_bytes()],
        bump,
    )]
    pub boveda: Box<Account<'info, Boveda>>,

    #[account(
        init,
        payer = creador,
        space = 8 + Politica::INIT_SPACE,
        seeds = [POLITICA_SEED, boveda.key().as_ref()],
        bump,
    )]
    pub politica: Box<Account<'info, Politica>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        init,
        payer = creador,
        associated_token::mint = mint,
        associated_token::authority = boveda,
        associated_token::token_program = token_program,
    )]
    pub boveda_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn handler(_ctx: Context<CrearBoveda>, _args: CrearBovedaArgs) -> Result<()> {
    err!(SolvexError::NotImplemented)
}
