//! `cerrar_regla`: only the rule owner closes it and recovers the rent.

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::{pubkey::Pubkey, signer::Signer};

#[test]
fn owner_closes_and_recovers_the_rent() {
    let mut env = setup();
    let owner = funded_keypair(&mut env);
    let regla = seed_regla(&mut env, owner.pubkey(), vec![DestinoReparto { destino: Pubkey::new_unique(), bps: 10_000 }]);
    let before = lamports(&env, &owner.pubkey());
    let rent = lamports(&env, &regla);
    assert!(rent > 0);

    let ix = cerrar_regla_ix(owner.pubkey(), regla);
    send(&mut env, ix, &[&owner]).unwrap();

    assert!(env.svm.get_account(&regla).is_none_or(|a| a.lamports == 0));
    assert_eq!(lamports(&env, &owner.pubkey()), before + rent);
}

#[test]
fn attack_other_wallet_cannot_close_the_rule() {
    let mut env = setup();
    let owner = funded_keypair(&mut env);
    let regla = seed_regla(&mut env, owner.pubkey(), vec![]);
    let thief = funded_keypair(&mut env);
    let ix = cerrar_regla_ix(thief.pubkey(), regla);
    assert!(send(&mut env, ix, &[&thief]).is_err());
    assert!(lamports(&env, &regla) > 0);
}
