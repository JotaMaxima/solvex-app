//! `cerrar_boveda`: the creator closes an empty vault and gets all the rent back.

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::{pubkey::Pubkey, signature::Keypair, signer::Signer};
use solvex::SolvexError;

struct Fx {
    env: Env,
    creator: Keypair,
    boveda: Pubkey,
    politica: Pubkey,
    vault_ata: Pubkey,
}

/// The creator is NOT the fee payer, so lamport deltas are exact.
fn fixture() -> Fx {
    let mut env = setup();
    let creator = funded_keypair(&mut env);
    let boveda = set_boveda(&mut env, creator.pubkey(), Pubkey::new_unique());
    let politica = set_politica(&mut env, boveda, Pubkey::default());
    let vault_ata = ata(&boveda, &env.mint);
    Fx { env, creator, boveda, politica, vault_ata }
}

fn close(f: &mut Fx) -> Result<(), litesvm::types::FailedTransactionMetadata> {
    let ix = cerrar_boveda_ix(&f.env, f.creator.pubkey(), f.boveda, f.politica);
    send(&mut f.env, ix, &[&f.creator])
}

fn gone(env: &Env, address: &Pubkey) -> bool {
    env.svm.get_account(address).is_none_or(|a| a.lamports == 0)
}

#[test]
fn closes_ata_politica_and_boveda_and_returns_all_rent() {
    let mut f = fixture();
    let creator = f.creator.pubkey();
    let before = lamports(&f.env, &creator);
    let rent = lamports(&f.env, &f.boveda) + lamports(&f.env, &f.politica) + lamports(&f.env, &f.vault_ata);
    assert!(rent > 0);

    close(&mut f).unwrap();

    assert!(gone(&f.env, &f.boveda));
    assert!(gone(&f.env, &f.politica));
    assert!(gone(&f.env, &f.vault_ata));
    assert_eq!(lamports(&f.env, &creator), before + rent);
}

#[test]
fn rejects_vault_with_tokens() {
    let mut f = fixture();
    set_token_account(&mut f.env, f.vault_ata, f.boveda, 1);
    assert_err(close(&mut f), SolvexError::VaultNotEmpty);
    assert!(!gone(&f.env, &f.boveda));
}

#[test]
fn rejects_vault_with_an_unpaid_member_claim() {
    // Empty ATA but the books still owe a member: closing would erase the claim.
    let mut f = fixture();
    let mut b = read_boveda(&f.env, &f.boveda);
    b.miembros[0].aportado = 10 * USDC;
    b.total_aportado = 10 * USDC;
    write_boveda(&mut f.env, f.boveda, &b);
    assert_err(close(&mut f), SolvexError::VaultNotEmpty);
    assert!(!gone(&f.env, &f.boveda));
}

#[test]
fn attack_only_the_creator_can_close() {
    let mut f = fixture();
    let thief = funded_keypair(&mut f.env);
    let ix = cerrar_boveda_ix(&f.env, thief.pubkey(), f.boveda, f.politica);
    assert!(send(&mut f.env, ix, &[&thief]).is_err());
    assert!(!gone(&f.env, &f.boveda));
    assert!(!gone(&f.env, &f.politica));
    assert!(!gone(&f.env, &f.vault_ata));
}
