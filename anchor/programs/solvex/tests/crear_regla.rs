//! `crear_regla`: 1..=4 distinct destinations whose basis points add up to 10000.

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::{pubkey::Pubkey, signer::Signer};
use solvex::SolvexError;

fn dest(bps: u16) -> DestinoReparto {
    DestinoReparto { destino: Pubkey::new_unique(), bps }
}

fn create(env: &mut Env, destinos: Vec<DestinoReparto>) -> Result<(), litesvm::types::FailedTransactionMetadata> {
    let owner = env.user.pubkey();
    let ix = crear_regla_ix(env, owner, destinos);
    send(env, ix, &[])
}

#[test]
fn stores_owner_mint_destinations_and_bump() {
    let mut env = setup();
    let owner = env.user.pubkey();
    let destinos = vec![dest(7_000), dest(3_000)];
    create(&mut env, destinos.clone()).unwrap();

    let (address, bump) = regla_pda(&owner);
    let acc = env.svm.get_account(&address).unwrap();
    assert_eq!(acc.owner, PROGRAM_ID);
    let regla = read_regla(&env, &address);
    assert_eq!(regla.owner, owner);
    assert_eq!(regla.mint, env.mint);
    assert_eq!(regla.destinos, destinos);
    assert_eq!(regla.bump, bump);
}

#[test]
fn accepts_four_destinations() {
    let mut env = setup();
    let destinos = vec![dest(2_500), dest(2_500), dest(2_500), dest(2_500)];
    create(&mut env, destinos).unwrap();
    let owner = env.user.pubkey();
    assert_eq!(read_regla(&env, &regla_pda(&owner).0).destinos.len(), 4);
}

#[test]
fn rejects_no_destinations() {
    let mut env = setup();
    assert_err(create(&mut env, vec![]), SolvexError::NoSplitDestinations);
}

#[test]
fn rejects_more_than_four_destinations() {
    let mut env = setup();
    let destinos = (0..5).map(|_| dest(2_000)).collect();
    assert_err(create(&mut env, destinos), SolvexError::TooManySplitDestinations);
}

#[test]
fn rejects_zero_bps() {
    let mut env = setup();
    assert_err(create(&mut env, vec![dest(10_000), dest(0)]), SolvexError::InvalidSplitTotal);
}

#[test]
fn rejects_sum_below_100_percent() {
    let mut env = setup();
    assert_err(create(&mut env, vec![dest(5_000), dest(4_999)]), SolvexError::InvalidSplitTotal);
}

#[test]
fn rejects_sum_above_100_percent() {
    let mut env = setup();
    assert_err(create(&mut env, vec![dest(5_000), dest(5_001)]), SolvexError::InvalidSplitTotal);
}

#[test]
fn rejects_sum_that_would_wrap_u16() {
    // 60000 + 60000 wraps to 54464 in u16; it must still be rejected.
    let mut env = setup();
    assert_err(create(&mut env, vec![dest(60_000), dest(60_000)]), SolvexError::InvalidSplitTotal);
}

#[test]
fn rejects_duplicate_destination() {
    let mut env = setup();
    let d = Pubkey::new_unique();
    let destinos = vec![
        DestinoReparto { destino: d, bps: 5_000 },
        DestinoReparto { destino: d, bps: 5_000 },
    ];
    assert_err(create(&mut env, destinos), SolvexError::SplitDestinationMismatch);
}

#[test]
fn rejects_default_destination() {
    let mut env = setup();
    let destinos = vec![DestinoReparto { destino: Pubkey::default(), bps: 10_000 }];
    assert_err(create(&mut env, destinos), SolvexError::InvalidRecipient);
}

#[test]
fn owner_cannot_create_a_second_rule() {
    let mut env = setup();
    create(&mut env, vec![dest(10_000)]).unwrap();
    assert!(create(&mut env, vec![dest(10_000)]).is_err());
}
