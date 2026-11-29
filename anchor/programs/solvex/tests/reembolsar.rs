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

// --- Recurring groups: carried credit (D7) --------------------------------------

/// Turns the group into a recurring one, pays period 1 as `payments` (USDC), releases it and
/// returns the ledger. Period 2 then starts with whatever credit/debt `liberar` carried.
fn first_period(g: &mut Group, payments: [u64; 3]) -> Boveda {
    let mut b = read_boveda(&g.env, &g.boveda);
    b.periodo = 30 * 86_400;
    b.modo_excedente = ModoExcedente::SaldoFavor;
    write_boveda(&mut g.env, g.boveda, &b);
    set_ata(&mut g.env, b.destinatario, 0);
    for (who, usdc) in payments.into_iter().enumerate() {
        pay(g, who, usdc * USDC);
    }
    set_clock(&mut g.env, T0 + 1001);
    let ix = liberar_ix(&g.env, g.boveda, b.destinatario);
    send(&mut g.env, ix, &[]).unwrap();
    read_boveda(&g.env, &g.boveda)
}

fn cancel_second_period(g: &mut Group) {
    let b = read_boveda(&g.env, &g.boveda);
    set_clock(&mut g.env, b.vencimiento + 3 * 86_400 + 1);
    let ix = cancelar_ix(g.boveda, &g.m[0].0.pubkey());
    send(&mut g.env, ix, &[&g.m[0].0]).unwrap();
}

#[test]
fn recurring_cancel_refunds_the_credit_carried_from_the_previous_period() {
    let mut g = group();
    let b = first_period(&mut g, [100, 130, 100]);
    assert_eq!(b.miembros[1].saldo_favor, 30 * USDC);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 30 * USDC);
    cancel_second_period(&mut g);

    let wallets: Vec<Pubkey> = g.m.iter().map(|(k, _)| k.pubkey()).collect();
    let before: Vec<u64> = g.m.iter().map(|(_, a)| token_balance(&g.env, a)).collect();
    for w in &wallets {
        refund(&mut g, *w).unwrap();
    }
    let after: Vec<u64> = g.m.iter().map(|(_, a)| token_balance(&g.env, a)).collect();
    assert_eq!(after[0] - before[0], 0);
    assert_eq!(after[1] - before[1], 30 * USDC, "B gets its carried credit back");
    assert_eq!(after[2] - before[2], 0);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 0);
    let b = read_boveda(&g.env, &g.boveda);
    assert_eq!(b.total_aportado, 0);
    for m in &b.miembros {
        assert_eq!((m.aportado, m.saldo_favor, m.deuda, m.reintegrado), (0, 0, 0, true));
    }
}

#[test]
fn recurring_cancel_without_defaulters_empties_the_vault() {
    // Period 2 is partly paid on top of the carried credit.
    let mut g = group();
    first_period(&mut g, [100, 130, 100]);
    pay(&mut g, 0, 100 * USDC);
    pay(&mut g, 1, 40 * USDC);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 170 * USDC);
    cancel_second_period(&mut g);

    let wallets: Vec<Pubkey> = g.m.iter().map(|(k, _)| k.pubkey()).collect();
    let before: Vec<u64> = g.m.iter().map(|(_, a)| token_balance(&g.env, a)).collect();
    for w in &wallets {
        refund(&mut g, *w).unwrap();
    }
    let after: Vec<u64> = g.m.iter().map(|(_, a)| token_balance(&g.env, a)).collect();
    assert_eq!(after[0] - before[0], 100 * USDC);
    assert_eq!(after[1] - before[1], 70 * USDC, "40 paid + 30 carried");
    assert_eq!(after[2] - before[2], 0);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 0);
    assert_eq!(read_boveda(&g.env, &g.boveda).total_aportado, 0);
}

#[test]
fn recurring_cancel_caps_refunds_at_what_the_vault_holds_when_someone_defaulted() {
    // Period 1: C pays only 40, B covers 60 of C's quota. The vault pays 300 and keeps 0,
    // so B's carried credit of 60 is an unbacked claim on C (DOC03: "El programa no puede
    // obligar a nadie a pagar").
    let mut g = group();
    let b = first_period(&mut g, [100, 160, 40]);
    assert_eq!((b.miembros[1].saldo_favor, b.miembros[2].deuda), (60 * USDC, 60 * USDC));
    assert_eq!(token_balance(&g.env, &g.vault_ata), 0);
    pay(&mut g, 0, 100 * USDC);
    cancel_second_period(&mut g);

    let wallets: Vec<Pubkey> = g.m.iter().map(|(k, _)| k.pubkey()).collect();
    let before: Vec<u64> = g.m.iter().map(|(_, a)| token_balance(&g.env, a)).collect();
    for w in &wallets {
        refund(&mut g, *w).unwrap();
    }
    let after: Vec<u64> = g.m.iter().map(|(_, a)| token_balance(&g.env, a)).collect();
    assert_eq!(after[0] - before[0], 100 * USDC);
    assert_eq!(after[1] - before[1], 0, "B's claim on C is capped: nothing left to pay it");
    assert_eq!(after[2] - before[2], 0, "C's debt is not backed by tokens");
    assert_eq!(token_balance(&g.env, &g.vault_ata), 0);
    let b = read_boveda(&g.env, &g.boveda);
    assert_eq!(b.total_aportado, 0);
    assert!(b.miembros.iter().all(|m| m.reintegrado && m.saldo_favor == 0 && m.deuda == 0));
}

#[test]
fn recurring_cancel_never_pays_more_than_the_remaining_total() {
    // Same ledger, B refunded first: it is paid up to what is in the vault, A gets the rest.
    let mut g = group();
    first_period(&mut g, [100, 160, 40]);
    pay(&mut g, 0, 100 * USDC);
    cancel_second_period(&mut g);

    let b_wallet = g.m[1].0.pubkey();
    let b_before = token_balance(&g.env, &g.m[1].1);
    refund(&mut g, b_wallet).unwrap();
    assert_eq!(token_balance(&g.env, &g.m[1].1) - b_before, 60 * USDC);
    let a_wallet = g.m[0].0.pubkey();
    let a_before = token_balance(&g.env, &g.m[0].1);
    refund(&mut g, a_wallet).unwrap();
    assert_eq!(token_balance(&g.env, &g.m[0].1) - a_before, 40 * USDC);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 0);
    assert_eq!(read_boveda(&g.env, &g.boveda).total_aportado, 0);
}
