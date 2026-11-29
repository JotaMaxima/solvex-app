//! `aceptar_acuerdo`: only the payee accepts, once.

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::signer::Signer;
use solvex::SolvexError;

/// Anchor `ConstraintHasOne`: the frozen `has_one = cobrador` runs before the handler.
const HAS_ONE: u32 = 2001;

#[test]
fn payee_accepts() {
    let mut x = exchange();
    x.crear(acuerdo_args()).unwrap();
    x.aceptar().unwrap();
    assert_eq!(read_acuerdo(&x.env, &x.acuerdo).estado, EstadoAcuerdo::Aceptado);
    assert_eq!(token_balance(&x.env, &ata(&x.acuerdo, &x.env.mint)), AGREEMENT_AMOUNT);
}

#[test]
fn rejects_signer_that_is_not_the_payee() {
    let mut x = exchange();
    x.crear(acuerdo_args()).unwrap();
    let ix = aceptar_acuerdo_ix(x.payer.pubkey(), x.acuerdo);
    let err = send(&mut x.env, ix, &[&x.payer]).unwrap_err();
    assert_eq!(error_code(&err), Some(HAS_ONE));
    assert_eq!(read_acuerdo(&x.env, &x.acuerdo).estado, EstadoAcuerdo::Creado);
}

#[test]
fn rejects_second_acceptance() {
    let mut x = exchange();
    x.crear(acuerdo_args()).unwrap();
    x.aceptar().unwrap();
    assert_err(x.aceptar(), SolvexError::AgreementAlreadyAccepted);
}

#[test]
fn rejects_acceptance_after_route_registered() {
    let mut x = exchange();
    let payee = x.payee.pubkey();
    x.until_route(payee);
    assert_err(x.aceptar(), SolvexError::InvalidAgreementState);
}
