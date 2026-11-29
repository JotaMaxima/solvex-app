//! `reembolsar_acuerdo`: after the deadline anyone sends the escrow back to the payer.

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::signer::Signer;
use solvex::SolvexError;

#[test]
fn refunds_the_payer_in_full_and_closes_accounts_after_the_deadline() {
    let mut x = exchange();
    let payer = x.payer.pubkey();
    let sol_before = lamports(&x.env, &payer);
    let provider = x.provider;
    x.until_route(provider); // route registered but never confirmed
    let escrow = ata(&x.acuerdo, &x.env.mint);

    set_clock(&mut x.env, PLAZO + 1);
    x.reembolsar().unwrap(); // paid and sent by an unrelated wallet (the env user)

    assert_eq!(token_balance(&x.env, &x.payer_ata), 1_000 * USDC);
    assert!(x.env.svm.get_account(&x.acuerdo).is_none_or(|a| a.lamports == 0));
    assert!(x.env.svm.get_account(&escrow).is_none_or(|a| a.lamports == 0));
    assert_eq!(lamports(&x.env, &payer), sol_before, "rent returned to the payer");
}

#[test]
fn refunds_a_never_accepted_agreement() {
    let mut x = exchange();
    x.crear(acuerdo_args()).unwrap();
    set_clock(&mut x.env, PLAZO + 1);
    x.reembolsar().unwrap();
    assert_eq!(token_balance(&x.env, &x.payer_ata), 1_000 * USDC);
}

#[test]
fn attack_refund_before_the_deadline_fails() {
    let mut x = exchange();
    x.crear(acuerdo_args()).unwrap();
    assert_err(x.reembolsar(), SolvexError::DeadlineNotReached);
    set_clock(&mut x.env, PLAZO); // the deadline itself still belongs to the payee
    assert_err(x.reembolsar(), SolvexError::DeadlineNotReached);
    assert_eq!(token_balance(&x.env, &ata(&x.acuerdo, &x.env.mint)), AGREEMENT_AMOUNT);
}

#[test]
fn double_refund_fails() {
    let mut x = exchange();
    x.crear(acuerdo_args()).unwrap();
    set_clock(&mut x.env, PLAZO + 1);
    x.reembolsar().unwrap();
    assert!(x.reembolsar().is_err());
}
