//! `reembolsar`: on a cancelled vault each member recovers exactly what they put in.

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::{pubkey::Pubkey, signature::Keypair, signer::Signer};
use solvex::SolvexError;

const GRACE_END: i64 = T0 + 1000 + 3 * 86_400;

struct Group {
    env: Env,
    boveda: Pubkey,
    vault_ata: Pubkey,
    m: Vec<(Keypair, Pubkey)>,
}

fn group() -> Group {
    let mut env = setup();
    let m: Vec<(Keypair, Pubkey)> = (0..3).map(|_| funded_member(&mut env, 500 * USDC)).collect();
    let members = m.iter().map(|(k, _)| member(k.pubkey(), 100 * USDC)).collect();
    let (boveda, vault_ata) = seed_split(&mut env, m[0].0.pubkey(), Pubkey::new_unique(), members);
    Group { env, boveda, vault_ata, m }
}

fn pay(g: &mut Group, who: usize, amount: u64) {
    let (kp, ata) = (&g.m[who].0, g.m[who].1);
    let ix = aportar_ix(&g.env, g.boveda, &kp.pubkey(), ata, amount);
    send(&mut g.env, ix, &[kp]).unwrap();
}

fn cancel(g: &mut Group) {
    set_clock(&mut g.env, GRACE_END + 1);
    let ix = cancelar_ix(g.boveda, &g.m[2].0.pubkey());
    send(&mut g.env, ix, &[&g.m[2].0]).unwrap();
}

fn refund(g: &mut Group, who: Pubkey) -> Result<(), litesvm::types::FailedTransactionMetadata> {
    let ix = reembolsar_ix(&g.env, g.boveda, who);
    send(&mut g.env, ix, &[])
}

#[test]
fn every_member_recovers_their_contribution() {
    let mut g = group();
    pay(&mut g, 0, 100 * USDC);
    pay(&mut g, 1, 40 * USDC);
    cancel(&mut g);

    for i in [0usize, 1] {
        let wallet = g.m[i].0.pubkey();
        refund(&mut g, wallet).unwrap();
    }
    assert_eq!(token_balance(&g.env, &g.m[0].1), 500 * USDC);
    assert_eq!(token_balance(&g.env, &g.m[1].1), 500 * USDC);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 0);
    let b = read_boveda(&g.env, &g.boveda);
    assert_eq!(b.total_aportado, 0);
    assert_eq!(b.estado, EstadoBoveda::Cancelada);
    assert!(b.miembros[0].reintegrado && b.miembros[1].reintegrado);
    assert_eq!(b.miembros[0].aportado, 0);
}

#[test]
fn member_who_paid_nothing_is_marked_without_transfer() {
    let mut g = group();
    pay(&mut g, 0, 100 * USDC);
    cancel(&mut g);
    let wallet = g.m[2].0.pubkey();
    refund(&mut g, wallet).unwrap();
    assert_eq!(token_balance(&g.env, &g.m[2].1), 500 * USDC);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 100 * USDC);
    assert!(read_boveda(&g.env, &g.boveda).miembros[2].reintegrado);
}

#[test]
fn rejects_active_vault() {
    let mut g = group();
    pay(&mut g, 0, 100 * USDC);
    let wallet = g.m[0].0.pubkey();
    assert_err(refund(&mut g, wallet), SolvexError::NotCancelled);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 100 * USDC);
}

#[test]
fn rejects_released_vault() {
    let mut g = group();
    let mut b = read_boveda(&g.env, &g.boveda);
    b.estado = EstadoBoveda::Liberada;
    write_boveda(&mut g.env, g.boveda, &b);
    let wallet = g.m[0].0.pubkey();
    assert_err(refund(&mut g, wallet), SolvexError::NotCancelled);
}

#[test]
fn rejects_non_member() {
    let mut g = group();
    pay(&mut g, 0, 100 * USDC);
    cancel(&mut g);
    let stranger = Pubkey::new_unique();
    set_ata(&mut g.env, stranger, 0);
    assert_err(refund(&mut g, stranger), SolvexError::NotAMember);
}

#[test]
fn rejects_double_refund() {
    let mut g = group();
    pay(&mut g, 0, 100 * USDC);
    pay(&mut g, 1, 100 * USDC);
    cancel(&mut g);
    let wallet = g.m[0].0.pubkey();
    refund(&mut g, wallet).unwrap();
    assert_err(refund(&mut g, wallet), SolvexError::AlreadyRefunded);
    // The other member's money is still in the vault.
    assert_eq!(token_balance(&g.env, &g.vault_ata), 100 * USDC);
}
