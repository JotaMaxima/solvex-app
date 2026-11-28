//! `cancelar`: any member cancels an incomplete SolarSplit after due date + grace.

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::{pubkey::Pubkey, signature::Keypair, signer::Signer};
use solvex::SolvexError;

const GRACE_END: i64 = T0 + 1000 + 3 * 86_400;

struct Group {
    env: Env,
    boveda: Pubkey,
    m: Vec<(Keypair, Pubkey)>,
}

fn group() -> Group {
    let mut env = setup();
    let m: Vec<(Keypair, Pubkey)> = (0..3).map(|_| funded_member(&mut env, 500 * USDC)).collect();
    let members = m.iter().map(|(k, _)| member(k.pubkey(), 100 * USDC)).collect();
    let (boveda, _) = seed_split(&mut env, m[0].0.pubkey(), Pubkey::new_unique(), members);
    Group { env, boveda, m }
}

fn pay(g: &mut Group, who: usize, amount: u64) {
    let (kp, ata) = (&g.m[who].0, g.m[who].1);
    let ix = aportar_ix(&g.env, g.boveda, &kp.pubkey(), ata, amount);
    send(&mut g.env, ix, &[kp]).unwrap();
}

fn cancel(g: &mut Group, who: usize) -> Result<(), litesvm::types::FailedTransactionMetadata> {
    let ix = cancelar_ix(g.boveda, &g.m[who].0.pubkey());
    send(&mut g.env, ix, &[&g.m[who].0])
}

#[test]
fn member_cancels_incomplete_pool_after_grace() {
    let mut g = group();
    pay(&mut g, 0, 100 * USDC);
    pay(&mut g, 1, 50 * USDC);
    set_clock(&mut g.env, GRACE_END + 1);
    cancel(&mut g, 2).unwrap();
    let b = read_boveda(&g.env, &g.boveda);
    assert_eq!(b.estado, EstadoBoveda::Cancelada);
    // Contributions are untouched until each member is refunded.
    assert_eq!(b.total_aportado, 150 * USDC);
    assert_eq!(b.miembros[0].aportado, 100 * USDC);
}

#[test]
fn rejects_non_member() {
    let mut g = group();
    set_clock(&mut g.env, GRACE_END + 1);
    let outsider = funded_keypair(&mut g.env);
    let ix = cancelar_ix(g.boveda, &outsider.pubkey());
    assert_err(send(&mut g.env, ix, &[&outsider]), SolvexError::NotAMember);
    assert_eq!(read_boveda(&g.env, &g.boveda).estado, EstadoBoveda::Activa);
}

#[test]
fn rejects_before_due_date() {
    let mut g = group();
    set_clock(&mut g.env, T0 + 500);
    assert_err(cancel(&mut g, 0), SolvexError::GracePeriodNotOver);
}

#[test]
fn rejects_during_grace_period() {
    let mut g = group();
    set_clock(&mut g.env, T0 + 1000 + 86_400);
    assert_err(cancel(&mut g, 0), SolvexError::GracePeriodNotOver);
}

#[test]
fn grace_boundary_is_exclusive() {
    let mut g = group();
    set_clock(&mut g.env, GRACE_END);
    assert_err(cancel(&mut g, 0), SolvexError::GracePeriodNotOver);
    set_clock(&mut g.env, GRACE_END + 1);
    cancel(&mut g, 0).unwrap();
}

#[test]
fn rejects_complete_pool() {
    let mut g = group();
    for i in 0..3 {
        pay(&mut g, i, 100 * USDC);
    }
    set_clock(&mut g.env, GRACE_END + 1);
    assert_err(cancel(&mut g, 0), SolvexError::PoolComplete);
}

#[test]
fn rejects_pool_covered_by_someone_elses_excess() {
    let mut g = group();
    pay(&mut g, 0, 50 * USDC);
    pay(&mut g, 1, 250 * USDC);
    set_clock(&mut g.env, GRACE_END + 1);
    assert_err(cancel(&mut g, 2), SolvexError::PoolComplete);
}

#[test]
fn rejects_already_cancelled() {
    let mut g = group();
    set_clock(&mut g.env, GRACE_END + 1);
    cancel(&mut g, 0).unwrap();
    assert_err(cancel(&mut g, 1), SolvexError::VaultNotActive);
}

#[test]
fn rejects_released_vault() {
    let mut g = group();
    let mut b = read_boveda(&g.env, &g.boveda);
    b.estado = EstadoBoveda::Liberada;
    write_boveda(&mut g.env, g.boveda, &b);
    set_clock(&mut g.env, GRACE_END + 1);
    assert_err(cancel(&mut g, 0), SolvexError::VaultNotActive);
}

#[test]
fn rejects_non_split_vault() {
    let mut g = group();
    let mut b = read_boveda(&g.env, &g.boveda);
    b.tipo = TipoBoveda::SolarVault;
    write_boveda(&mut g.env, g.boveda, &b);
    set_clock(&mut g.env, GRACE_END + 1);
    assert_err(cancel(&mut g, 0), SolvexError::InvalidVaultType);
}
