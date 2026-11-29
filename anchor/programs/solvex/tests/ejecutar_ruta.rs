//! `ejecutar_ruta`: the agent only REGISTERS a route inside the policy; no funds move.

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::{pubkey::Pubkey, signer::Signer};
use solvex::SolvexError;

/// Anchor `ConstraintHasOne`: the frozen `has_one = agente` runs before the handler.
const HAS_ONE: u32 = 2001;

fn accepted() -> Exchange {
    let mut x = exchange();
    x.crear(acuerdo_args()).unwrap();
    x.aceptar().unwrap();
    x
}

#[test]
fn records_route_and_destination_without_moving_funds() {
    let mut x = accepted();
    let escrow = ata(&x.acuerdo, &x.env.mint);
    let provider = x.provider;
    let (escrow_before, payer_before) = (token_balance(&x.env, &escrow), token_balance(&x.env, &x.payer_ata));

    x.ruta("sepa-eurc-usdc", provider).unwrap();

    let a = read_acuerdo(&x.env, &x.acuerdo);
    assert_eq!(a.estado, EstadoAcuerdo::RutaRegistrada);
    assert_eq!(a.ruta_id, "sepa-eurc-usdc");
    assert_eq!(a.destino, Some(provider));
    assert_eq!(a.monto, AGREEMENT_AMOUNT);
    assert_eq!(token_balance(&x.env, &escrow), escrow_before);
    assert_eq!(token_balance(&x.env, &x.payer_ata), payer_before);
    assert_eq!(escrow_before, AGREEMENT_AMOUNT);
}

#[test]
fn attack_destination_outside_the_policy() {
    let mut x = accepted();
    let escrow = ata(&x.acuerdo, &x.env.mint);
    assert_err(x.ruta("sepa-eurc-usdc", Pubkey::new_unique()), SolvexError::DestinationNotAllowed);
    let a = read_acuerdo(&x.env, &x.acuerdo);
    assert_eq!(a.estado, EstadoAcuerdo::Aceptado);
    assert_eq!(a.destino, None);
    assert_eq!(token_balance(&x.env, &escrow), AGREEMENT_AMOUNT);
}

#[test]
fn attack_signer_that_is_not_the_agent() {
    let mut x = accepted();
    let thief = funded_keypair(&mut x.env);
    let provider = x.provider;
    let ix = ejecutar_ruta_ix(thief.pubkey(), x.politica, x.acuerdo, "sepa-eurc-usdc", provider);
    let err = send(&mut x.env, ix, &[&thief]).unwrap_err();
    assert_eq!(error_code(&err), Some(HAS_ONE));
    assert_eq!(read_acuerdo(&x.env, &x.acuerdo).estado, EstadoAcuerdo::Aceptado);
}

#[test]
fn rejects_amount_above_the_policy_limit() {
    let mut x = accepted();
    let mut p = read_politica(&x.env, &x.politica);
    p.monto_maximo = AGREEMENT_AMOUNT - 1;
    write_politica(&mut x.env, x.politica, &p);
    let provider = x.provider;
    assert_err(x.ruta("r", provider), SolvexError::AmountExceedsLimit);
}

#[test]
fn zero_limit_means_unlimited() {
    let mut x = accepted();
    let mut p = read_politica(&x.env, &x.politica);
    p.monto_maximo = 0;
    write_politica(&mut x.env, x.politica, &p);
    let provider = x.provider;
    x.ruta("r", provider).unwrap();
}

#[test]
fn amount_equal_to_the_limit_is_allowed() {
    let mut x = accepted();
    let mut p = read_politica(&x.env, &x.politica);
    p.monto_maximo = AGREEMENT_AMOUNT;
    write_politica(&mut x.env, x.politica, &p);
    let provider = x.provider;
    x.ruta("r", provider).unwrap();
}

#[test]
fn rejects_agreement_not_accepted() {
    let mut x = exchange();
    x.crear(acuerdo_args()).unwrap();
    let provider = x.provider;
    assert_err(x.ruta("r", provider), SolvexError::AgreementNotAccepted);
}

#[test]
fn rejects_second_route() {
    let mut x = accepted();
    let provider = x.provider;
    x.ruta("r", provider).unwrap();
    let payee = x.payee.pubkey();
    assert_err(x.ruta("other", payee), SolvexError::AgreementNotAccepted);
    assert_eq!(read_acuerdo(&x.env, &x.acuerdo).ruta_id, "r");
}

#[test]
fn rejects_after_the_deadline() {
    let mut x = accepted();
    set_clock(&mut x.env, PLAZO + 1);
    let provider = x.provider;
    assert_err(x.ruta("r", provider), SolvexError::DeadlineExpired);
}

#[test]
fn route_id_of_32_bytes_is_ok_and_33_is_not() {
    let mut x = accepted();
    let provider = x.provider;
    assert_err(x.ruta(&"a".repeat(33), provider), SolvexError::RouteIdTooLong);
    x.ruta(&"a".repeat(32), provider).unwrap();
}
