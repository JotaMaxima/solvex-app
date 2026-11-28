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
