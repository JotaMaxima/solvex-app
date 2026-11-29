//! `aportar`: members deposit in parts; non-members and bad states are rejected.

mod common;

use common::*;
use solana_sdk::signer::Signer;
use solvex::SolvexError;

struct Fixture {
    env: Env,
    boveda: solana_sdk::pubkey::Pubkey,
    vault_ata: solana_sdk::pubkey::Pubkey,
    a: solana_sdk::signature::Keypair,
    a_ata: solana_sdk::pubkey::Pubkey,
    b: solana_sdk::signature::Keypair,
}

fn fixture() -> Fixture {
    let mut env = setup();
    let (a, a_ata) = funded_member(&mut env, 500 * USDC);
    let (b, _) = funded_member(&mut env, 500 * USDC);
    let (c, _) = funded_member(&mut env, 500 * USDC);
    let members = vec![
        member(a.pubkey(), 100 * USDC),
        member(b.pubkey(), 100 * USDC),
        member(c.pubkey(), 100 * USDC),
    ];
    let dest = solana_sdk::pubkey::Pubkey::new_unique();
    let (boveda, vault_ata) = seed_split(&mut env, a.pubkey(), dest, members);
    Fixture { env, boveda, vault_ata, a, a_ata, b }
}

#[test]
fn member_contributes_in_parts() {
    let mut f = fixture();
    let a = f.a.pubkey();
    let ix1 = aportar_ix(&f.env, f.boveda, &a, f.a_ata, 40 * USDC);
    send(&mut f.env, ix1, &[&f.a]).unwrap();
    let ix2 = aportar_ix(&f.env, f.boveda, &a, f.a_ata, 70 * USDC);
    send(&mut f.env, ix2, &[&f.a]).unwrap();

    let b = read_boveda(&f.env, &f.boveda);
    assert_eq!(b.miembros[0].aportado, 110 * USDC);
    assert_eq!(b.miembros[1].aportado, 0);
    assert_eq!(b.total_aportado, 110 * USDC);
    assert_eq!(b.estado, EstadoBoveda::Activa);
    assert_eq!(token_balance(&f.env, &f.vault_ata), 110 * USDC);
    assert_eq!(token_balance(&f.env, &f.a_ata), 390 * USDC);
}

#[test]
fn rejects_zero_amount() {
    let mut f = fixture();
    let a = f.a.pubkey();
    let ix = aportar_ix(&f.env, f.boveda, &a, f.a_ata, 0);
    assert_err(send(&mut f.env, ix, &[&f.a]), SolvexError::InvalidAmount);
}

#[test]
fn rejects_non_member() {
    // Attack: a wallet outside the member list tries to put money in.
    let mut f = fixture();
    let (outsider, outsider_ata) = funded_member(&mut f.env, 100 * USDC);
    let ix = aportar_ix(&f.env, f.boveda, &outsider.pubkey(), outsider_ata, 10 * USDC);
    assert_err(send(&mut f.env, ix, &[&outsider]), SolvexError::NotAMember);
    assert_eq!(token_balance(&f.env, &f.vault_ata), 0);
    assert_eq!(read_boveda(&f.env, &f.boveda).total_aportado, 0);
}

#[test]
fn rejects_released_vault() {
    let mut f = fixture();
    let mut b = read_boveda(&f.env, &f.boveda);
    b.estado = EstadoBoveda::Liberada;
    write_boveda(&mut f.env, f.boveda, &b);
    let a = f.a.pubkey();
    let ix = aportar_ix(&f.env, f.boveda, &a, f.a_ata, 1);
    assert_err(send(&mut f.env, ix, &[&f.a]), SolvexError::VaultNotActive);
}

#[test]
fn rejects_cancelled_vault() {
    let mut f = fixture();
    let mut b = read_boveda(&f.env, &f.boveda);
    b.estado = EstadoBoveda::Cancelada;
    write_boveda(&mut f.env, f.boveda, &b);
    let a = f.a.pubkey();
    let ix = aportar_ix(&f.env, f.boveda, &a, f.a_ata, 1);
    assert_err(send(&mut f.env, ix, &[&f.a]), SolvexError::VaultNotActive);
}

#[test]
fn rejects_solar_exchange() {
    let mut f = fixture();
    let mut b = read_boveda(&f.env, &f.boveda);
    b.tipo = TipoBoveda::SolarExchange;
    write_boveda(&mut f.env, f.boveda, &b);
    let a = f.a.pubkey();
    let ix = aportar_ix(&f.env, f.boveda, &a, f.a_ata, 1);
    assert_err(send(&mut f.env, ix, &[&f.a]), SolvexError::InvalidVaultType);
}

#[test]
fn contributions_of_two_members_accumulate() {
    let mut f = fixture();
    let a = f.a.pubkey();
    let b_key = f.b.pubkey();
    let b_ata = ata(&b_key, &f.env.mint);
    let ix1 = aportar_ix(&f.env, f.boveda, &a, f.a_ata, 50 * USDC);
    send(&mut f.env, ix1, &[&f.a]).unwrap();
    let ix2 = aportar_ix(&f.env, f.boveda, &b_key, b_ata, 150 * USDC);
    send(&mut f.env, ix2, &[&f.b]).unwrap();
    let b = read_boveda(&f.env, &f.boveda);
    assert_eq!(b.miembros[0].aportado, 50 * USDC);
    assert_eq!(b.miembros[1].aportado, 150 * USDC);
    assert_eq!(b.total_aportado, 200 * USDC);
}

#[test]
fn rejects_a_contribution_that_overflows_the_member_ledger() {
    let mut f = fixture();
    let mut b = read_boveda(&f.env, &f.boveda);
    b.miembros[0].aportado = u64::MAX - 10;
    write_boveda(&mut f.env, f.boveda, &b);
    let a = f.a.pubkey();
    let ix = aportar_ix(&f.env, f.boveda, &a, f.a_ata, 20);
    assert_err(send(&mut f.env, ix, &[&f.a]), SolvexError::MathOverflow);
    // The failed transaction rolled the transfer back too.
    assert_eq!(token_balance(&f.env, &f.a_ata), 500 * USDC);
    assert_eq!(read_boveda(&f.env, &f.boveda).miembros[0].aportado, u64::MAX - 10);
}

#[test]
fn rejects_a_mint_that_is_not_the_vault_mint() {
    let mut f = fixture();
    let other = set_other_mint(&mut f.env);
    let a = f.a.pubkey();
    let mut ix = aportar_ix(&f.env, f.boveda, &a, f.a_ata, USDC);
    ix.accounts[2].pubkey = other;
    let err = send(&mut f.env, ix, &[&f.a]).unwrap_err();
    assert_eq!(error_code(&err), Some(2001));
}
