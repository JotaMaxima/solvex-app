//! Solvex — programmable vaults on Solana.
//!
//! One program, three modules: SolarSplit (group pool), SolarVault (savings goal)
//! and SolarExchange (cross-border escrow with an AI agent bounded by `Politica`).
//!
//! CONTRACT v1: accounts, seeds, signers and `has_one` links are frozen here.
//! Instruction bodies return `SolvexError::NotImplemented` until owner A implements them.
//! Any change to this file's public surface changes the IDL: see CONTRIBUTING.md.

use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod instructions;
pub mod state;
mod utils;

pub use constants::*;
pub use errors::*;
pub use instructions::*;
pub use state::*;

declare_id!("EWkGDpqcRYvbDvJJCofHND2UfEdfX5JkyGjvkjgMWR8W");

#[program]
pub mod solvex {
    use super::*;

    // --- Boveda (SolarSplit / SolarVault / SolarExchange) ----------------------

    pub fn crear_boveda(ctx: Context<CrearBoveda>, args: CrearBovedaArgs) -> Result<()> {
        instructions::crear_boveda::handler(ctx, args)
    }

    pub fn aportar(ctx: Context<Aportar>, monto: u64) -> Result<()> {
        instructions::aportar::handler(ctx, monto)
    }

    pub fn liberar(ctx: Context<Liberar>) -> Result<()> {
        instructions::liberar::handler(ctx)
    }

    pub fn reintegrar_excedente(ctx: Context<ReintegrarExcedente>) -> Result<()> {
        instructions::reintegrar_excedente::handler(ctx)
    }

    pub fn cancelar(ctx: Context<Cancelar>) -> Result<()> {
        instructions::cancelar::handler(ctx)
    }

    pub fn reembolsar(ctx: Context<Reembolsar>) -> Result<()> {
        instructions::reembolsar::handler(ctx)
    }

    pub fn retirar(ctx: Context<Retirar>, monto: u64) -> Result<()> {
        instructions::retirar::handler(ctx, monto)
    }

    pub fn cerrar_boveda(ctx: Context<CerrarBoveda>) -> Result<()> {
        instructions::cerrar_boveda::handler(ctx)
    }

    pub fn proponer_destinatario(
        ctx: Context<ProponerDestinatario>,
        nuevo_destinatario: Pubkey,
    ) -> Result<()> {
        instructions::proponer_destinatario::handler(ctx, nuevo_destinatario)
    }

    pub fn aprobar_destinatario(ctx: Context<AprobarDestinatario>) -> Result<()> {
        instructions::aprobar_destinatario::handler(ctx)
    }

    // --- ReglaReparto ----------------------------------------------------------

    pub fn crear_regla(ctx: Context<CrearRegla>, destinos: Vec<DestinoReparto>) -> Result<()> {
        instructions::crear_regla::handler(ctx, destinos)
    }

    pub fn repartir_cobro<'info>(ctx: Context<'info, RepartirCobro<'info>>, monto: u64) -> Result<()> {
        instructions::repartir_cobro::handler(ctx, monto)
    }

    pub fn cerrar_regla(ctx: Context<CerrarRegla>) -> Result<()> {
        instructions::cerrar_regla::handler(ctx)
    }

    // --- Acuerdo (SolarExchange) ----------------------------------------------

    pub fn crear_acuerdo(ctx: Context<CrearAcuerdo>, args: CrearAcuerdoArgs) -> Result<()> {
        instructions::crear_acuerdo::handler(ctx, args)
    }

    pub fn aceptar_acuerdo(ctx: Context<AceptarAcuerdo>) -> Result<()> {
        instructions::aceptar_acuerdo::handler(ctx)
    }

    pub fn ejecutar_ruta(ctx: Context<EjecutarRuta>, ruta_id: String, destino: Pubkey) -> Result<()> {
        instructions::ejecutar_ruta::handler(ctx, ruta_id, destino)
    }

    pub fn confirmar_entrega<'info>(ctx: Context<'info, ConfirmarEntrega<'info>>) -> Result<()> {
        instructions::confirmar_entrega::handler(ctx)
    }

    pub fn reembolsar_acuerdo(ctx: Context<ReembolsarAcuerdo>) -> Result<()> {
        instructions::reembolsar_acuerdo::handler(ctx)
    }
}
