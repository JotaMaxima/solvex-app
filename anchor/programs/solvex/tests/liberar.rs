//! `liberar`: permissionless, idempotent release with period accounting (D1-D4).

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

/// SolarSplit "Depto 3B": 3 members x 100 USDC, due at T0 + 1000.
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

fn release(g: &mut Group) -> Result<(), litesvm::types::FailedTransactionMetadata> {
    let ix = liberar_ix(&g.env, g.boveda, g.landlord);
    send(&mut g.env, ix, &[])
}

fn after_due(g: &mut Group) {
    set_clock(&mut g.env, T0 + 1001);
}

#[test]
fn demo_depto_3b_pays_landlord_and_keeps_surplus_for_refund() {
    let mut g = group();
    // Contributions in parts; member B pays 120.
    pay(&mut g, 0, 40 * USDC);
    pay(&mut g, 1, 60 * USDC);
    pay(&mut g, 0, 60 * USDC);
    pay(&mut g, 2, 100 * USDC);
    pay(&mut g, 1, 60 * USDC);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 320 * USDC);

    after_due(&mut g);
    release(&mut g).unwrap();

    assert_eq!(token_balance(&g.env, &g.landlord_ata), 300 * USDC);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 20 * USDC);
    let b = read_boveda(&g.env, &g.boveda);
    assert_eq!(b.estado, EstadoBoveda::Liberada);
    assert_eq!(b.total_aportado, 20 * USDC);
    assert_eq!(b.miembros[0].aportado, 0);
    assert_eq!(b.miembros[1].aportado, 20 * USDC);
    assert_eq!(b.miembros[2].aportado, 0);
    for m in &b.miembros {
        assert_eq!((m.deuda, m.saldo_favor), (0, 0));
    }
}

#[test]
fn covering_scenario_registers_debt_and_credit() {
    let mut g = group();
    pay(&mut g, 0, 50 * USDC);
    pay(&mut g, 1, 150 * USDC);
    pay(&mut g, 2, 100 * USDC);
    after_due(&mut g);
    release(&mut g).unwrap();

    assert_eq!(token_balance(&g.env, &g.landlord_ata), 300 * USDC);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 0);
    let b = read_boveda(&g.env, &g.boveda);
    assert_eq!(b.estado, EstadoBoveda::Liberada);
    assert_eq!(b.miembros[0].deuda, 50 * USDC);
    assert_eq!(b.miembros[0].saldo_favor, 0);
    assert_eq!(b.miembros[1].saldo_favor, 50 * USDC);
    assert_eq!(b.miembros[1].deuda, 0);
    assert_eq!(b.miembros[2].deuda, 0);
    assert_eq!(b.miembros[2].saldo_favor, 0);
    assert!(b.miembros.iter().all(|m| m.aportado == 0));
    assert_eq!(b.total_aportado, 0);
}

#[test]
fn anyone_can_release_not_just_members() {
    // The env user (fee payer) is not a member; release works.
    let mut g = group();
    for i in 0..3 {
        pay(&mut g, i, 100 * USDC);
    }
    after_due(&mut g);
    assert!(!g.m.iter().any(|(k, _)| k.pubkey() == g.env.user.pubkey()));
    release(&mut g).unwrap();
    assert_eq!(token_balance(&g.env, &g.landlord_ata), 300 * USDC);
}

#[test]
fn releasing_twice_is_rejected() {
    // Attack: cron and a user both fire `liberar`; the second must fail.
    let mut g = group();
    for i in 0..3 {
        pay(&mut g, i, 100 * USDC);
    }
    after_due(&mut g);
    release(&mut g).unwrap();
    assert_err(release(&mut g), SolvexError::AlreadyReleased);
    assert_eq!(token_balance(&g.env, &g.landlord_ata), 300 * USDC);
}

#[test]
fn rejects_release_before_due_date() {
    // Attack: pool is complete but the due date has not arrived.
    let mut g = group();
    for i in 0..3 {
        pay(&mut g, i, 100 * USDC);
    }
    assert_err(release(&mut g), SolvexError::ReleaseConditionsNotMet);
    assert_eq!(token_balance(&g.env, &g.landlord_ata), 0);
    assert_eq!(read_boveda(&g.env, &g.boveda).estado, EstadoBoveda::Activa);
}

#[test]
fn rejects_release_with_incomplete_pool() {
    let mut g = group();
    pay(&mut g, 0, 100 * USDC);
    pay(&mut g, 1, 100 * USDC);
    pay(&mut g, 2, 99 * USDC);
    after_due(&mut g);
    assert_err(release(&mut g), SolvexError::ReleaseConditionsNotMet);
}

#[test]
fn due_date_boundary_is_inclusive() {
    let mut g = group();
    for i in 0..3 {
        pay(&mut g, i, 100 * USDC);
    }
    set_clock(&mut g.env, T0 + 999);
    assert_err(release(&mut g), SolvexError::ReleaseConditionsNotMet);
    set_clock(&mut g.env, T0 + 1000);
    release(&mut g).unwrap();
}

#[test]
fn rejects_cancelled_vault() {
    let mut g = group();
    let mut b = read_boveda(&g.env, &g.boveda);
    b.estado = EstadoBoveda::Cancelada;
    write_boveda(&mut g.env, g.boveda, &b);
    after_due(&mut g);
    assert_err(release(&mut g), SolvexError::VaultNotActive);
}

#[test]
fn rejects_solar_exchange() {
    let mut g = group();
    let mut b = read_boveda(&g.env, &g.boveda);
    b.tipo = TipoBoveda::SolarExchange;
    write_boveda(&mut g.env, g.boveda, &b);
    assert_err(release(&mut g), SolvexError::InvalidVaultType);
}

#[test]
fn rejects_wrong_recipient() {
    let mut g = group();
    for i in 0..3 {
        pay(&mut g, i, 100 * USDC);
    }
    after_due(&mut g);
    let thief = Pubkey::new_unique();
    set_ata(&mut g.env, thief, 0);
    let ix = liberar_ix(&g.env, g.boveda, thief);
    let res = send(&mut g.env, ix, &[]);
    // Anchor ConstraintHasOne.
    assert_eq!(error_code(&res.unwrap_err()), Some(2001));
}

#[test]
fn recurring_group_rolls_the_period() {
    let mut g = group();
    let mut b = read_boveda(&g.env, &g.boveda);
    b.periodo = 30 * 86_400;
    b.modo_excedente = ModoExcedente::SaldoFavor;
    write_boveda(&mut g.env, g.boveda, &b);

    pay(&mut g, 0, 100 * USDC);
    pay(&mut g, 1, 130 * USDC);
    pay(&mut g, 2, 100 * USDC);
    after_due(&mut g);
    release(&mut g).unwrap();

    assert_eq!(token_balance(&g.env, &g.landlord_ata), 300 * USDC);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 30 * USDC);
    let b = read_boveda(&g.env, &g.boveda);
    assert_eq!(b.estado, EstadoBoveda::Activa);
    assert_eq!(b.vencimiento, T0 + 1000 + 30 * 86_400);
    assert_eq!(b.total_aportado, 30 * USDC);
    assert!(b.miembros.iter().all(|m| m.aportado == 0 && m.deuda == 0));
    assert_eq!(b.miembros[1].saldo_favor, 30 * USDC);
    // Next period the vault already holds B's 30: dues are 100 + 70 + 100.
    assert_eq!(b.sum_due().unwrap(), 270 * USDC);

    // Same period: the new due date has not arrived.
    assert_err(release(&mut g), SolvexError::ReleaseConditionsNotMet);
}

#[test]
fn recurring_covering_carries_debt_and_credit() {
    let mut g = group();
    let mut b = read_boveda(&g.env, &g.boveda);
    b.periodo = 86_400 * 30;
    b.modo_excedente = ModoExcedente::SaldoFavor;
    write_boveda(&mut g.env, g.boveda, &b);
    pay(&mut g, 0, 50 * USDC);
    pay(&mut g, 1, 150 * USDC);
    pay(&mut g, 2, 100 * USDC);
    after_due(&mut g);
    release(&mut g).unwrap();
    let b = read_boveda(&g.env, &g.boveda);
    assert_eq!(b.miembros[0].deuda, 50 * USDC);
    assert_eq!(b.miembros[1].saldo_favor, 50 * USDC);
    assert_eq!(b.total_aportado, 0);
    // Next quotas: A owes 150, B owes 50, C owes 100.
    assert_eq!(b.miembros[0].due().unwrap(), 150 * USDC);
    assert_eq!(b.miembros[1].due().unwrap(), 50 * USDC);
}

// --- SolarVault ------------------------------------------------------------

/// SolarVault (id 1) of member 0, goal 500 USDC, due at T0 + 1000.
fn savings() -> Group {
    let mut g = group();
    let owner = g.m[0].0.pubkey();
    let mut b = read_boveda(&g.env, &g.boveda);
    b.tipo = TipoBoveda::SolarVault;
    b.destinatario = owner;
    b.monto_meta = 500 * USDC;
    b.miembros = vec![member(owner, 500 * USDC)];
    write_boveda(&mut g.env, g.boveda, &b);
    g.landlord = owner;
    g.landlord_ata = g.m[0].1;
    g
}

#[test]
fn vault_releases_everything_when_goal_is_reached_early() {
    let mut g = savings();
    pay(&mut g, 0, 300 * USDC);
    assert_err(release(&mut g), SolvexError::ReleaseConditionsNotMet);
    pay(&mut g, 0, 200 * USDC);
    let before = token_balance(&g.env, &g.landlord_ata);
    release(&mut g).unwrap();
    assert_eq!(token_balance(&g.env, &g.landlord_ata), before + 500 * USDC);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 0);
    let b = read_boveda(&g.env, &g.boveda);
    assert_eq!(b.estado, EstadoBoveda::Liberada);
    assert_eq!(b.total_aportado, 0);
    assert_eq!(b.miembros[0].aportado, 0);
}

#[test]
fn vault_releases_partial_savings_at_due_date() {
    let mut g = savings();
    pay(&mut g, 0, 200 * USDC);
    let before = token_balance(&g.env, &g.landlord_ata);
    after_due(&mut g);
    release(&mut g).unwrap();
    assert_eq!(token_balance(&g.env, &g.landlord_ata), before + 200 * USDC);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 0);
    assert_err(release(&mut g), SolvexError::AlreadyReleased);
}

/// Anchor `ConstraintHasOne`: the frozen `has_one = mint` runs before the handler.
const HAS_ONE: u32 = 2001;

#[test]
fn rejects_when_the_vault_holds_less_than_the_goal() {
    // Counters say the pool is covered but the token account is short (never reachable
    // through `aportar`; guards the transfer against a corrupted ledger).
    let mut g = group();
    let mut b = read_boveda(&g.env, &g.boveda);
    for m in b.miembros.iter_mut() {
        m.aportado = 100 * USDC;
    }
    b.total_aportado = 300 * USDC;
    write_boveda(&mut g.env, g.boveda, &b);
    after_due(&mut g);
    assert_err(release(&mut g), SolvexError::InsufficientFunds);
    assert_eq!(token_balance(&g.env, &g.landlord_ata), 0);
    assert_eq!(read_boveda(&g.env, &g.boveda).estado, EstadoBoveda::Activa);
}

#[test]
fn rejects_a_mint_that_is_not_the_vault_mint() {
    let mut g = group();
    for who in 0..3 {
        pay(&mut g, who, 100 * USDC);
    }
    after_due(&mut g);
    let other = set_other_mint(&mut g.env);
    let mut ix = liberar_ix(&g.env, g.boveda, g.landlord);
    ix.accounts[2].pubkey = other;
    let err = send(&mut g.env, ix, &[]).unwrap_err();
    assert_eq!(error_code(&err), Some(HAS_ONE));
    assert_eq!(token_balance(&g.env, &g.vault_ata), 300 * USDC);
}
