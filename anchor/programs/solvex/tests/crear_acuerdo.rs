//! `crear_acuerdo`: the payer funds the escrow and opens an agreement with a SolarExchange payee.

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::{pubkey::Pubkey, signer::Signer};
use solvex::SolvexError;

#[test]
fn creates_the_agreement_and_funds_the_escrow() {
    let mut x = exchange();
    let payer_sol_before = lamports(&x.env, &x.payer.pubkey());
    x.crear(acuerdo_args()).unwrap();

    let a = read_acuerdo(&x.env, &x.acuerdo);
    assert_eq!(a.pagador, x.payer.pubkey());
    assert_eq!(a.cobrador, x.payee.pubkey());
    assert_eq!(a.id, ACUERDO_ID);
    assert_eq!(a.mint, x.env.mint);
    assert_eq!(a.monto, AGREEMENT_AMOUNT);
    assert_eq!(a.moneda_origen, "EUR");
    assert_eq!(a.moneda_destino, "ARS");
    assert_eq!(a.politica, x.politica);
    assert_eq!(a.ruta_id, "");
    assert_eq!(a.destino, None);
    assert_eq!(a.plazo, PLAZO);
    assert_eq!(a.estado, EstadoAcuerdo::Creado);
    assert_eq!(a.bump, acuerdo_pda(&x.payer.pubkey(), ACUERDO_ID).1);

    let escrow = ata(&x.acuerdo, &x.env.mint);
    assert_eq!(token_balance(&x.env, &escrow), AGREEMENT_AMOUNT);
    assert_eq!(token_balance(&x.env, &x.payer_ata), 1_000 * USDC - AGREEMENT_AMOUNT);
    // The payer pays the rent of both accounts.
    assert!(lamports(&x.env, &x.payer.pubkey()) < payer_sol_before);
}

#[test]
fn rejects_zero_amount() {
    let mut x = exchange();
    let mut args = acuerdo_args();
    args.monto = 0;
    assert_err(x.crear(args), SolvexError::InvalidAmount);
}

#[test]
fn rejects_invalid_currency_codes() {
    for (origen, destino) in [("", "ARS"), ("EUR", ""), ("TOOLONGCC", "ARS"), ("EUR", "TOOLONGCC")] {
        let mut x = exchange();
        let mut args = acuerdo_args();
        args.moneda_origen = origen.to_string();
        args.moneda_destino = destino.to_string();
        assert_err(x.crear(args), SolvexError::InvalidCurrency);
    }
}

#[test]
fn accepts_eight_byte_currency_codes() {
    let mut x = exchange();
    let mut args = acuerdo_args();
    args.moneda_origen = "ABCDEFGH".to_string();
    x.crear(args).unwrap();
}

#[test]
fn rejects_deadline_not_in_the_future() {
    let mut x = exchange();
    let mut args = acuerdo_args();
    args.plazo = T0;
    assert_err(x.crear(args), SolvexError::InvalidDueDate);
}

#[test]
fn rejects_payee_vault_that_is_not_solar_exchange() {
    let mut x = exchange();
    let mut b = read_boveda(&x.env, &x.boveda);
    b.tipo = TipoBoveda::SolarSplit;
    write_boveda(&mut x.env, x.boveda, &b);
    assert_err(x.crear(acuerdo_args()), SolvexError::PolicyMismatch);
}

#[test]
fn rejects_policy_of_another_payee() {
    // The vault belongs to someone other than the declared payee.
    let mut x = exchange();
    let ix = crear_acuerdo_ix(
        &x.env,
        x.payer.pubkey(),
        Pubkey::new_unique(),
        x.boveda,
        x.politica,
        x.payer_ata,
        acuerdo_args(),
    );
    assert_err(send(&mut x.env, ix, &[&x.payer]), SolvexError::PolicyMismatch);
}

#[test]
fn rejects_insufficient_payer_funds() {
    let mut x = exchange();
    set_token_account(&mut x.env, x.payer_ata, x.payer.pubkey(), AGREEMENT_AMOUNT - 1);
    assert_err(x.crear(acuerdo_args()), SolvexError::InsufficientFunds);
}

#[test]
fn rejects_vault_with_another_mint() {
    let mut x = exchange();
    let mut b = read_boveda(&x.env, &x.boveda);
    b.mint = Pubkey::new_unique();
    write_boveda(&mut x.env, x.boveda, &b);
    assert_err(x.crear(acuerdo_args()), SolvexError::InvalidMint);
}
