//! `retirar`: the SolarVault owner withdraws instantly, and only the owner.

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::{pubkey::Pubkey, signer::Signer};
use solvex::SolvexError;

struct Fx {
    env: Env,
    boveda: Pubkey,
    vault_ata: Pubkey,
    owner_ata: Pubkey,
}

/// SolarVault owned by the env user holding 100 USDC (all of it the owner's).
fn fixture() -> Fx {
    let mut env = setup();
    let owner = env.user.pubkey();
    let boveda = set_boveda(&mut env, owner, owner);
    let mut b = read_boveda(&env, &boveda);
    b.tipo = TipoBoveda::SolarVault;
    b.miembros[0].aportado = 100 * USDC;
    b.total_aportado = 100 * USDC;
    write_boveda(&mut env, boveda, &b);
    let vault_ata = set_ata(&mut env, boveda, 100 * USDC);
    let owner_ata = set_ata(&mut env, owner, 5 * USDC);
    Fx { env, boveda, vault_ata, owner_ata }
}

fn withdraw(f: &mut Fx, monto: u64) -> Result<(), litesvm::types::FailedTransactionMetadata> {
    let owner = f.env.user.pubkey();
    let ix = retirar_ix(&f.env, f.boveda, owner, f.owner_ata, monto);
    send(&mut f.env, ix, &[])
}

#[test]
fn partial_withdraw_moves_tokens_and_decrements_accounting() {
    let mut f = fixture();
    withdraw(&mut f, 30 * USDC).unwrap();
    assert_eq!(token_balance(&f.env, &f.owner_ata), 35 * USDC);
    assert_eq!(token_balance(&f.env, &f.vault_ata), 70 * USDC);
    let b = read_boveda(&f.env, &f.boveda);
    assert_eq!(b.total_aportado, 70 * USDC);
    assert_eq!(b.miembros[0].aportado, 70 * USDC);
    assert_eq!(b.estado, EstadoBoveda::Activa);
}

#[test]
fn full_withdraw_empties_the_vault() {
    let mut f = fixture();
    withdraw(&mut f, 100 * USDC).unwrap();
    assert_eq!(token_balance(&f.env, &f.vault_ata), 0);
    let b = read_boveda(&f.env, &f.boveda);
    assert_eq!(b.total_aportado, 0);
    assert_eq!(b.miembros[0].aportado, 0);
}

#[test]
fn rejects_zero_amount() {
    let mut f = fixture();
    assert_err(withdraw(&mut f, 0), SolvexError::InvalidAmount);
}

#[test]
fn rejects_amount_above_balance() {
    let mut f = fixture();
    assert_err(withdraw(&mut f, 100 * USDC + 1), SolvexError::InsufficientFunds);
    assert_eq!(token_balance(&f.env, &f.vault_ata), 100 * USDC);
}

#[test]
fn rejects_non_savings_vault() {
    let mut f = fixture();
    let mut b = read_boveda(&f.env, &f.boveda);
    b.tipo = TipoBoveda::SolarSplit;
    write_boveda(&mut f.env, f.boveda, &b);
    assert_err(withdraw(&mut f, USDC), SolvexError::InvalidVaultType);
}

#[test]
fn rejects_inactive_vault() {
    let mut f = fixture();
    let mut b = read_boveda(&f.env, &f.boveda);
    b.estado = EstadoBoveda::Liberada;
    write_boveda(&mut f.env, f.boveda, &b);
    assert_err(withdraw(&mut f, USDC), SolvexError::VaultNotActive);
}

#[test]
fn rejects_withdrawing_more_than_the_owner_contributed() {
    // Stray tokens in the ATA are not the owner's accounting: checked_sub fails.
    let mut f = fixture();
    set_token_account(&mut f.env, f.vault_ata, f.boveda, 150 * USDC);
    assert_err(withdraw(&mut f, 120 * USDC), SolvexError::MathOverflow);
}

#[test]
fn attack_other_wallet_cannot_withdraw() {
    let mut f = fixture();
    let thief = funded_keypair(&mut f.env);
    let thief_ata = set_ata(&mut f.env, thief.pubkey(), 0);
    let ix = retirar_ix(&f.env, f.boveda, thief.pubkey(), thief_ata, 10 * USDC);
    assert!(send(&mut f.env, ix, &[&thief]).is_err());
    assert_eq!(token_balance(&f.env, &f.vault_ata), 100 * USDC);
    assert_eq!(token_balance(&f.env, &thief_ata), 0);
}
