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

pub fn handler(ctx: Context<CrearBoveda>, args: CrearBovedaArgs) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let creador = ctx.accounts.creador.key();

    require!(args.nombre.len() <= MAX_NOMBRE_LEN as usize, SolvexError::NameTooLong);
    require!(
        args.destinos_permitidos.len() <= MAX_DESTINOS_PERMITIDOS as usize,
        SolvexError::TooManyAllowedDestinations
    );
    require!(!args.miembros.is_empty(), SolvexError::NoMembers);
    require!(args.miembros.len() <= MAX_MIEMBROS as usize, SolvexError::TooManyMembers);
    for (i, m) in args.miembros.iter().enumerate() {
        require!(
            !args.miembros[..i].iter().any(|o| o.wallet == m.wallet),
            SolvexError::DuplicateMember
        );
    }
    require!(args.destinatario != Pubkey::default(), SolvexError::InvalidRecipient);

    // One-shot groups reintegrate surplus; recurring groups carry it as saldo_favor.
    require!(args.periodo >= 0, SolvexError::InvalidPeriod);
    let recurring = args.periodo > 0;
    require!(
        recurring == (args.modo_excedente == ModoExcedente::SaldoFavor),
        SolvexError::InvalidPeriod
    );

    match args.tipo {
        TipoBoveda::SolarSplit => {
            let mut sum: u64 = 0;
            for m in &args.miembros {
                require!(m.cuota > 0, SolvexError::InvalidQuota);
                sum = sum.checked_add(m.cuota).ok_or(SolvexError::MathOverflow)?;
            }
            require!(sum == args.monto_meta, SolvexError::QuotaSumMismatch);
            require!(args.vencimiento > now, SolvexError::InvalidDueDate);
        }
        TipoBoveda::SolarVault => {
            require!(
                args.miembros.len() == 1 && args.miembros[0].wallet == creador,
                SolvexError::InvalidVaultType
            );
            require!(args.destinatario == creador, SolvexError::InvalidRecipient);
            require!(args.miembros[0].cuota > 0, SolvexError::InvalidQuota);
            require!(args.miembros[0].cuota == args.monto_meta, SolvexError::QuotaSumMismatch);
            require!(args.vencimiento > now, SolvexError::InvalidDueDate);
        }
        TipoBoveda::SolarExchange => {
            require!(
                args.miembros.len() == 1 && args.miembros[0].wallet == creador,
                SolvexError::InvalidVaultType
            );
            require!(args.monto_meta == 0, SolvexError::InvalidAmount);
        }
    }

    let boveda = &mut ctx.accounts.boveda;
    boveda.creador = creador;
    boveda.id = args.id;
    boveda.tipo = args.tipo;
    boveda.estado = EstadoBoveda::Activa;
    boveda.nombre = args.nombre;
    boveda.mint = ctx.accounts.mint.key();
    boveda.destinatario = args.destinatario;
    boveda.monto_meta = args.monto_meta;
    boveda.vencimiento = args.vencimiento;
    boveda.dias_gracia = args.dias_gracia;
    boveda.periodo = args.periodo;
    boveda.modo_excedente = args.modo_excedente;
    boveda.total_aportado = 0;
    boveda.miembros = args
        .miembros
        .iter()
        .map(|m| Miembro {
            wallet: m.wallet,
            cuota: m.cuota,
            aportado: 0,
            deuda: 0,
            saldo_favor: 0,
            aprobo_destinatario: false,
            reintegrado: false,
        })
        .collect();
    boveda.destinatario_propuesto = None;
    boveda.bump = ctx.bumps.boveda;

    let politica = &mut ctx.accounts.politica;
    politica.boveda = boveda.key();
    politica.agente = args.agente;
    politica.destinos_permitidos = args.destinos_permitidos;
    politica.monto_maximo = args.monto_maximo;
    politica.bump = ctx.bumps.politica;
    Ok(())
}
