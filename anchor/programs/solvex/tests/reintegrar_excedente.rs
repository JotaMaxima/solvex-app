//! `reintegrar_excedente`: returns each member what they put on top of their dues.

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::{pubkey::Pubkey, signature::Keypair, signer::Signer};
use solvex::SolvexError;

struct Group {
    env: Env,
    boveda: Pubkey,
    vault_ata: Pubkey,
    landlord: Pubkey,
    landlord_ata: Pubkey,
    m: Vec<(Keypair, Pubkey)>,
}

fn group() -> Group {
    let mut env = setup();
    let m: Vec<(Keypair, Pubkey)> = (0..3).map(|_| funded_member(&mut env, 500 * USDC)).collect();
    let members = m.iter().map(|(k, _)| member(k.pubkey(), 100 * USDC)).collect();
    let landlord = Pubkey::new_unique();
    let landlord_ata = set_ata(&mut env, landlord, 0);
    let (boveda, vault_ata) = seed_split(&mut env, m[0].0.pubkey(), landlord, members);
    Group { env, boveda, vault_ata, landlord, landlord_ata, m }
}

fn pay(g: &mut Group, who: usize, amount: u64) {
    let (kp, ata) = (&g.m[who].0, g.m[who].1);
    let ix = aportar_ix(&g.env, g.boveda, &kp.pubkey(), ata, amount);
    send(&mut g.env, ix, &[kp]).unwrap();
}

fn release(g: &mut Group) {
    set_clock(&mut g.env, T0 + 1001);
    let ix = liberar_ix(&g.env, g.boveda, g.landlord);
    send(&mut g.env, ix, &[]).unwrap();
}

fn reintegrar(g: &mut Group, who: Pubkey) -> Result<(), litesvm::types::FailedTransactionMetadata> {
    let ix = reintegrar_ix(&g.env, g.boveda, who);
    send(&mut g.env, ix, &[])
}

/// Group where member 1 paid 120 and the vault is released: 20 USDC of surplus.
fn released_with_surplus() -> Group {
    let mut g = group();
    pay(&mut g, 0, 100 * USDC);
    pay(&mut g, 1, 120 * USDC);
    pay(&mut g, 2, 100 * USDC);
    release(&mut g);
    g
}

#[test]
fn demo_depto_3b_end_to_end() {
    let mut g = group();
    // 3 members x 100 USDC, contributions in parts, one member pays 120.
    pay(&mut g, 0, 30 * USDC);
    pay(&mut g, 1, 70 * USDC);
    pay(&mut g, 0, 70 * USDC);
    pay(&mut g, 2, 100 * USDC);
    pay(&mut g, 1, 50 * USDC);
    set_clock(&mut g.env, T0 + 1001);
    let ix = liberar_ix(&g.env, g.boveda, g.landlord);
    send(&mut g.env, ix, &[]).unwrap();
    assert_eq!(token_balance(&g.env, &g.landlord_ata), 300 * USDC);

    let wallet = g.m[1].0.pubkey();
    let ata = g.m[1].1;
    let before = token_balance(&g.env, &ata);
    reintegrar(&mut g, wallet).unwrap();
    assert_eq!(token_balance(&g.env, &ata), before + 20 * USDC);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 0);
    let b = read_boveda(&g.env, &g.boveda);
    assert_eq!(b.total_aportado, 0);
    assert_eq!(b.miembros[1].aportado, 0);
    assert!(b.miembros[1].reintegrado);
    assert_eq!(b.estado, EstadoBoveda::Liberada);
}

#[test]
fn refunds_exactly_the_surplus() {
    let mut g = released_with_surplus();
    let wallet = g.m[1].0.pubkey();
    let ata = g.m[1].1;
    let before = token_balance(&g.env, &ata);
    reintegrar(&mut g, wallet).unwrap();
    assert_eq!(token_balance(&g.env, &ata) - before, 20 * USDC);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 0);
}

#[test]
fn rejects_before_release() {
    let mut g = group();
    pay(&mut g, 1, 120 * USDC);
    let wallet = g.m[1].0.pubkey();
    assert_err(reintegrar(&mut g, wallet), SolvexError::NotReleased);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 120 * USDC);
}

#[test]
fn rejects_cancelled_vault() {
    let mut g = group();
    let mut b = read_boveda(&g.env, &g.boveda);
    b.estado = EstadoBoveda::Cancelada;
    write_boveda(&mut g.env, g.boveda, &b);
    let wallet = g.m[1].0.pubkey();
    assert_err(reintegrar(&mut g, wallet), SolvexError::NotReleased);
}

#[test]
fn rejects_non_member() {
    let mut g = released_with_surplus();
    let stranger = Pubkey::new_unique();
    set_ata(&mut g.env, stranger, 0);
    assert_err(reintegrar(&mut g, stranger), SolvexError::NotAMember);
}

#[test]
fn rejects_second_refund() {
    let mut g = released_with_surplus();
    let wallet = g.m[1].0.pubkey();
    reintegrar(&mut g, wallet).unwrap();
    assert_err(reintegrar(&mut g, wallet), SolvexError::AlreadyRefunded);
}

#[test]
fn rejects_member_without_surplus() {
    let mut g = released_with_surplus();
    let wallet = g.m[0].0.pubkey();
    assert_err(reintegrar(&mut g, wallet), SolvexError::NoSurplus);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 20 * USDC);
}

#[test]
fn refund_cannot_be_redirected_to_another_ata() {
    // The member ATA is bound to the member key by the account constraints.
    let mut g = released_with_surplus();
    let wallet = g.m[1].0.pubkey();
    let mut ix = reintegrar_ix(&g.env, g.boveda, wallet);
    let other_ata = g.m[0].1;
    // miembro_ata is the last-but-one account meta.
    let n = ix.accounts.len();
    ix.accounts[n - 2].pubkey = other_ata;
    assert!(send(&mut g.env, ix, &[]).is_err());
    assert_eq!(token_balance(&g.env, &g.vault_ata), 20 * USDC);
}
