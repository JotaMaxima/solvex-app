//! `confirmar_entrega`: only the payee moves the escrow, to the registered destination.

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::{pubkey::Pubkey, signer::Signer};
use solvex::SolvexError;

/// Anchor `ConstraintHasOne`: the frozen `has_one = cobrador` runs before the handler.
const HAS_ONE: u32 = 2001;

/// Route registered to the payee wallet; its ATA exists.
fn ready() -> (Exchange, Pubkey, Pubkey) {
    let mut x = exchange();
    let payee = x.payee.pubkey();
    let payee_ata = set_ata(&mut x.env, payee, 0);
    x.until_route(payee);
    (x, payee, payee_ata)
}

#[test]
fn pays_the_destination_closes_accounts_and_returns_rent_to_the_payer() {
    let (mut x, payee, payee_ata) = ready();
    let escrow = ata(&x.acuerdo, &x.env.mint);
    let payer = x.payer.pubkey();
    let payer_sol_before = lamports(&x.env, &payer);
    let rent = lamports(&x.env, &x.acuerdo) + lamports(&x.env, &escrow);

    x.confirmar(payee).unwrap();

    assert_eq!(token_balance(&x.env, &payee_ata), AGREEMENT_AMOUNT);
    assert!(x.env.svm.get_account(&x.acuerdo).is_none_or(|a| a.lamports == 0), "acuerdo closed");
    assert!(x.env.svm.get_account(&escrow).is_none_or(|a| a.lamports == 0), "escrow closed");
    assert_eq!(lamports(&x.env, &payer), payer_sol_before + rent);
}

#[test]
fn pays_a_provider_destination_when_the_route_says_so() {
    let mut x = exchange();
    let provider = x.provider;
    let provider_ata = set_ata(&mut x.env, provider, 0);
    x.until_route(provider);
    x.confirmar(provider).unwrap();
    assert_eq!(token_balance(&x.env, &provider_ata), AGREEMENT_AMOUNT);
}

#[test]
fn attack_someone_other_than_the_payee_confirms() {
    let (mut x, _payee, payee_ata) = ready();
    let payee = x.payee.pubkey();
    let thief = funded_keypair(&mut x.env);
    let ix = confirmar_entrega_ix(&x.env, thief.pubkey(), x.payer.pubkey(), x.acuerdo, payee, None);
    let err = send(&mut x.env, ix, &[&thief]).unwrap_err();
    assert_eq!(error_code(&err), Some(HAS_ONE));
    // The payer cannot confirm either.
    let ix = confirmar_entrega_ix(&x.env, x.payer.pubkey(), x.payer.pubkey(), x.acuerdo, payee, None);
    let err = send(&mut x.env, ix, &[&x.payer]).unwrap_err();
    assert_eq!(error_code(&err), Some(HAS_ONE));
    assert_eq!(token_balance(&x.env, &payee_ata), 0);
    assert_eq!(token_balance(&x.env, &ata(&x.acuerdo, &x.env.mint)), AGREEMENT_AMOUNT);
}

#[test]
fn rejects_without_a_registered_route() {
    let mut x = exchange();
    let payee = x.payee.pubkey();
    set_ata(&mut x.env, payee, 0);
    x.crear(acuerdo_args()).unwrap();
    x.aceptar().unwrap();
    assert_err(x.confirmar(payee), SolvexError::RouteNotRegistered);
}

#[test]
fn rejects_after_the_deadline() {
    let (mut x, payee, _) = ready();
    set_clock(&mut x.env, PLAZO + 1);
    assert_err(x.confirmar(payee), SolvexError::DeadlineExpired);
    assert_eq!(token_balance(&x.env, &ata(&x.acuerdo, &x.env.mint)), AGREEMENT_AMOUNT);
}

#[test]
fn confirms_exactly_at_the_deadline() {
    let (mut x, payee, payee_ata) = ready();
    set_clock(&mut x.env, PLAZO);
    x.confirmar(payee).unwrap();
    assert_eq!(token_balance(&x.env, &payee_ata), AGREEMENT_AMOUNT);
}

#[test]
fn attack_delivery_account_differs_from_the_registered_destination() {
    let (mut x, _payee, payee_ata) = ready();
    let other = x.provider;
    let other_ata = set_ata(&mut x.env, other, 0);
    assert_err(x.confirmar(other), SolvexError::DestinationMismatch);
    assert_eq!(token_balance(&x.env, &other_ata), 0);
    assert_eq!(token_balance(&x.env, &payee_ata), 0);
}

#[test]
fn attack_refund_after_confirm_fails() {
    let (mut x, payee, _) = ready();
    x.confirmar(payee).unwrap();
    set_clock(&mut x.env, PLAZO + 1);
    assert!(x.reembolsar().is_err());
}

#[test]
fn attack_confirm_after_refund_fails() {
    let (mut x, payee, payee_ata) = ready();
    set_clock(&mut x.env, PLAZO + 1);
    x.reembolsar().unwrap();
    assert!(x.confirmar(payee).is_err());
    assert_eq!(token_balance(&x.env, &payee_ata), 0);
}

#[test]
fn double_confirm_fails() {
    let (mut x, payee, payee_ata) = ready();
    x.confirmar(payee).unwrap();
    assert!(x.confirmar(payee).is_err());
    assert_eq!(token_balance(&x.env, &payee_ata), AGREEMENT_AMOUNT);
}

// --- Split through the payee's ReglaReparto (S19, D5) ------------------------------

/// Lucia (the payee) has a rule: 60% to the "Depto 3B" pool, 40% to the "Notebook" goal.
/// (A share for her own wallet is not supported in this version: D5 / repartir_cobro.)
struct Split {
    x: Exchange,
    payee: Pubkey,
    payee_ata: Pubkey,
    regla: Pubkey,
    pool: (Pubkey, Pubkey),
    goal: (Pubkey, Pubkey),
}

fn split_fixture() -> Split {
    let mut x = exchange();
    let payee = x.payee.pubkey();
    let payee_ata = set_ata(&mut x.env, payee, 0);
    let friend = Pubkey::new_unique();
    let pool = seed_split(
        &mut x.env,
        friend,
        Pubkey::new_unique(),
        vec![member(friend, 150 * USDC), member(payee, 150 * USDC)],
    );
    // The exchange vault already lives at (payee, id 1): the goal is created by someone else.
    let goal_creator = Pubkey::new_unique();
    let goal = seed_split(&mut x.env, goal_creator, goal_creator, vec![member(payee, 500 * USDC)]);
    let mut g = read_boveda(&x.env, &goal.0);
    g.tipo = TipoBoveda::SolarVault;
    g.nombre = "Notebook".to_string();
    write_boveda(&mut x.env, goal.0, &g);
    let regla = seed_regla(
        &mut x.env,
        payee,
        vec![
            DestinoReparto { destino: pool.0, bps: 6_000 },
            DestinoReparto { destino: goal.0, bps: 4_000 },
        ],
    );
    x.until_route(payee);
    Split { x, payee, payee_ata, regla, pool, goal }
}

fn confirm_split(s: &mut Split, remaining: Vec<anchor_lang::prelude::AccountMeta>) -> Result<(), litesvm::types::FailedTransactionMetadata> {
    let mut ix = confirmar_entrega_ix(&s.x.env, s.payee, s.x.payer.pubkey(), s.x.acuerdo, s.payee, Some(s.regla));
    ix.accounts.extend(remaining);
    send(&mut s.x.env, ix, &[&s.x.payee])
}

#[test]
fn splits_the_escrow_across_the_rule_destinations_and_closes_everything() {
    let mut s = split_fixture();
    let escrow = ata(&s.x.acuerdo, &s.x.env.mint);
    let payer = s.x.payer.pubkey();
    let payer_sol_before = lamports(&s.x.env, &payer);
    let rent = lamports(&s.x.env, &s.x.acuerdo) + lamports(&s.x.env, &escrow);
    let rem = split_remaining(&s.x.env, &[s.pool.0, s.goal.0]);

    confirm_split(&mut s, rem).unwrap();

    assert_eq!(token_balance(&s.x.env, &s.pool.1), 180 * USDC);
    assert_eq!(token_balance(&s.x.env, &s.goal.1), 120 * USDC);
    assert_eq!(token_balance(&s.x.env, &s.payee_ata), 0, "the whole payment went through the rule");
    let pool = read_boveda(&s.x.env, &s.pool.0);
    assert_eq!(pool.total_aportado, 180 * USDC);
    assert_eq!(pool.miembros[1].aportado, 180 * USDC, "Lucia's contribution");
    assert_eq!(pool.miembros[0].aportado, 0);
    let goal = read_boveda(&s.x.env, &s.goal.0);
    assert_eq!(goal.total_aportado, 120 * USDC);
    assert_eq!(goal.miembros[0].aportado, 120 * USDC);
    assert!(s.x.env.svm.get_account(&s.x.acuerdo).is_none_or(|a| a.lamports == 0), "acuerdo closed");
    assert!(s.x.env.svm.get_account(&escrow).is_none_or(|a| a.lamports == 0), "escrow closed");
    assert_eq!(lamports(&s.x.env, &payer), payer_sol_before + rent);
}

#[test]
fn split_rejects_missing_remaining_accounts_and_keeps_the_escrow_intact() {
    let mut s = split_fixture();
    assert_err(confirm_split(&mut s, vec![]), SolvexError::InvalidRemainingAccounts);
    let escrow = ata(&s.x.acuerdo, &s.x.env.mint);
    assert_eq!(token_balance(&s.x.env, &escrow), AGREEMENT_AMOUNT);
    assert_eq!(token_balance(&s.x.env, &s.payee_ata), 0);
}

#[test]
fn attack_split_with_a_vault_that_is_not_in_the_rule() {
    let mut s = split_fixture();
    let thief = Pubkey::new_unique();
    let other = seed_split(&mut s.x.env, thief, thief, vec![member(s.payee, 100 * USDC)]);
    let rem = split_remaining(&s.x.env, &[s.pool.0, other.0]);
    assert_err(confirm_split(&mut s, rem), SolvexError::SplitDestinationMismatch);
    assert_eq!(token_balance(&s.x.env, &other.1), 0);
    assert_eq!(token_balance(&s.x.env, &ata(&s.x.acuerdo, &s.x.env.mint)), AGREEMENT_AMOUNT);
}

#[test]
fn split_rejects_a_destination_vault_where_the_payee_is_not_a_member() {
    let mut s = split_fixture();
    let mut pool = read_boveda(&s.x.env, &s.pool.0);
    pool.miembros = vec![member(Pubkey::new_unique(), 300 * USDC)];
    write_boveda(&mut s.x.env, s.pool.0, &pool);
    let rem = split_remaining(&s.x.env, &[s.pool.0, s.goal.0]);
    assert_err(confirm_split(&mut s, rem), SolvexError::NotAMember);
}

#[test]
fn split_still_requires_the_registered_destination() {
    let mut s = split_fixture();
    let rem = split_remaining(&s.x.env, &[s.pool.0, s.goal.0]);
    let other = s.x.provider;
    set_ata(&mut s.x.env, other, 0);
    let mut ix = confirmar_entrega_ix(&s.x.env, s.payee, s.x.payer.pubkey(), s.x.acuerdo, other, Some(s.regla));
    ix.accounts.extend(rem);
    assert_err(send(&mut s.x.env, ix, &[&s.x.payee]), SolvexError::DestinationMismatch);
}

#[test]
fn split_double_confirm_fails() {
    let mut s = split_fixture();
    let rem = split_remaining(&s.x.env, &[s.pool.0, s.goal.0]);
    confirm_split(&mut s, rem.clone()).unwrap();
    assert!(confirm_split(&mut s, rem).is_err());
    assert_eq!(token_balance(&s.x.env, &s.pool.1), 180 * USDC);
}
