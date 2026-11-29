//! `repartir_cobro`: the rule owner splits a payment across the rule destinations (D5).

#![allow(clippy::result_large_err)]

mod common;

use anchor_lang::prelude::AccountMeta;
use common::*;
use litesvm::types::FailedTransactionMetadata;
use solana_sdk::{pubkey::Pubkey, signature::Keypair, signer::Signer};
use solvex::SolvexError;

struct Fx {
    env: Env,
    owner: Keypair,
    owner_ata: Pubkey,
    regla: Pubkey,
    /// Destination vaults and their ATAs, in rule order.
    vaults: Vec<(Pubkey, Pubkey)>,
}

fn bps(destino: Pubkey, bps: u16) -> DestinoReparto {
    DestinoReparto { destino, bps }
}

/// Owner has `funds` and a rule over fresh SolarSplit vaults where the owner is a member.
fn fixture(split: &[u16], funds: u64) -> Fx {
    let mut env = setup();
    let owner = funded_keypair(&mut env);
    let owner_ata = set_ata(&mut env, owner.pubkey(), funds);
    let mut vaults = vec![];
    let mut destinos = vec![];
    for b in split {
        let creator = Pubkey::new_unique();
        let (boveda, boveda_ata) = seed_split(
            &mut env,
            creator,
            Pubkey::new_unique(),
            vec![member(creator, 50 * USDC), member(owner.pubkey(), 50 * USDC)],
        );
        vaults.push((boveda, boveda_ata));
        destinos.push(bps(boveda, *b));
    }
    let regla = seed_regla(&mut env, owner.pubkey(), destinos);
    Fx { env, owner, owner_ata, regla, vaults }
}

fn run(f: &mut Fx, monto: u64, remaining: Vec<AccountMeta>) -> Result<(), FailedTransactionMetadata> {
    let ix = repartir_ix(&f.env, f.owner.pubkey(), f.regla, f.owner_ata, monto, remaining);
    send(&mut f.env, ix, &[&f.owner])
}

fn all(f: &Fx) -> Vec<AccountMeta> {
    let bovedas: Vec<Pubkey> = f.vaults.iter().map(|v| v.0).collect();
    split_remaining(&f.env, &bovedas)
}

#[test]
fn splits_70_30_and_credits_the_owner_as_member() {
    let mut f = fixture(&[7_000, 3_000], 200 * USDC);
    let rem = all(&f);
    run(&mut f, 100 * USDC, rem).unwrap();

    assert_eq!(token_balance(&f.env, &f.owner_ata), 100 * USDC);
    assert_eq!(token_balance(&f.env, &f.vaults[0].1), 70 * USDC);
    assert_eq!(token_balance(&f.env, &f.vaults[1].1), 30 * USDC);
    for (i, expected) in [70 * USDC, 30 * USDC].into_iter().enumerate() {
        let b = read_boveda(&f.env, &f.vaults[i].0);
        assert_eq!(b.miembros[1].aportado, expected, "owner's contribution");
        assert_eq!(b.miembros[0].aportado, 0, "other members untouched");
        assert_eq!(b.total_aportado, expected);
        assert_eq!(b.estado, EstadoBoveda::Activa);
    }
}

#[test]
fn floors_shares_and_sends_the_remainder_to_the_last_destination() {
    // 1_000_001 * 3333 / 10000 = 333_300.33 -> 333_300 (x2); last gets 333_401.
    let mut f = fixture(&[3_333, 3_333, 3_334], 2 * USDC);
    let rem = all(&f);
    run(&mut f, 1_000_001, rem).unwrap();

    let got: Vec<u64> = f.vaults.iter().map(|v| token_balance(&f.env, &v.1)).collect();
    assert_eq!(got, vec![333_300, 333_300, 333_401]);
    assert_eq!(got.iter().sum::<u64>(), 1_000_001);
    assert_eq!(token_balance(&f.env, &f.owner_ata), 2 * USDC - 1_000_001);
    let credited: Vec<u64> = f.vaults.iter().map(|v| read_boveda(&f.env, &v.0).total_aportado).collect();
    assert_eq!(credited, got);
}

#[test]
fn credits_a_solar_vault_destination() {
    let mut f = fixture(&[10_000], 100 * USDC);
    let (boveda, _) = f.vaults[0];
    let mut b = read_boveda(&f.env, &boveda);
    b.tipo = TipoBoveda::SolarVault;
    b.miembros = vec![member(f.owner.pubkey(), 100 * USDC)];
    write_boveda(&mut f.env, boveda, &b);
    let rem = all(&f);
    run(&mut f, 25 * USDC, rem).unwrap();
    let b = read_boveda(&f.env, &boveda);
    assert_eq!(b.miembros[0].aportado, 25 * USDC);
    assert_eq!(b.total_aportado, 25 * USDC);
}

#[test]
fn rejects_zero_amount() {
    let mut f = fixture(&[10_000], 10 * USDC);
    let rem = all(&f);
    assert_err(run(&mut f, 0, rem), SolvexError::InvalidAmount);
}

#[test]
fn rejects_amount_above_balance() {
    let mut f = fixture(&[10_000], 10 * USDC);
    let rem = all(&f);
    assert_err(run(&mut f, 10 * USDC + 1, rem), SolvexError::InsufficientFunds);
}

#[test]
fn rejects_missing_remaining_accounts() {
    let mut f = fixture(&[5_000, 5_000], 10 * USDC);
    let mut rem = all(&f);
    rem.truncate(2);
    assert_err(run(&mut f, USDC, rem), SolvexError::InvalidRemainingAccounts);
    assert_err(run(&mut f, USDC, vec![]), SolvexError::InvalidRemainingAccounts);
}

#[test]
fn rejects_extra_remaining_accounts() {
    let mut f = fixture(&[10_000], 10 * USDC);
    let mut rem = all(&f);
    rem.push(AccountMeta::new(Pubkey::new_unique(), false));
    assert_err(run(&mut f, USDC, rem), SolvexError::InvalidRemainingAccounts);
}

#[test]
fn rejects_destinations_out_of_rule_order() {
    let mut f = fixture(&[7_000, 3_000], 10 * USDC);
    let bovedas = vec![f.vaults[1].0, f.vaults[0].0];
    let rem = split_remaining(&f.env, &bovedas);
    assert_err(run(&mut f, USDC, rem), SolvexError::SplitDestinationMismatch);
    assert_eq!(token_balance(&f.env, &f.owner_ata), 10 * USDC);
}

#[test]
fn rejects_a_vault_that_is_not_in_the_rule() {
    // Attack: swap a destination for a vault the owner controls.
    let mut f = fixture(&[10_000], 10 * USDC);
    let creator = Pubkey::new_unique();
    let (other, _) = seed_split(
        &mut f.env,
        creator,
        Pubkey::new_unique(),
        vec![member(f.owner.pubkey(), 100 * USDC)],
    );
    let rem = split_remaining(&f.env, &[other]);
    assert_err(run(&mut f, USDC, rem), SolvexError::SplitDestinationMismatch);
}

#[test]
fn rejects_a_token_account_that_is_not_the_destination_ata() {
    let mut f = fixture(&[10_000], 10 * USDC);
    let thief_ata = set_ata(&mut f.env, Pubkey::new_unique(), 0);
    let rem = vec![AccountMeta::new(f.vaults[0].0, false), AccountMeta::new(thief_ata, false)];
    assert_err(run(&mut f, USDC, rem), SolvexError::SplitDestinationMismatch);
    assert_eq!(token_balance(&f.env, &thief_ata), 0);
}

#[test]
fn rejects_a_destination_not_owned_by_the_program() {
    let mut f = fixture(&[10_000], 10 * USDC);
    // Rule points at a plain wallet (system-owned): not a Boveda.
    let wallet = Pubkey::new_unique();
    f.env.svm.airdrop(&wallet, LAMPORTS_PER_SOL).unwrap();
    let wallet_ata = set_ata(&mut f.env, wallet, 0);
    f.regla = seed_regla(&mut f.env, f.owner.pubkey(), vec![bps(wallet, 10_000)]);
    let rem = vec![AccountMeta::new(wallet, false), AccountMeta::new(wallet_ata, false)];
    assert_err(run(&mut f, USDC, rem), SolvexError::InvalidRemainingAccounts);
}

#[test]
fn rejects_a_vault_with_another_mint() {
    let mut f = fixture(&[10_000], 10 * USDC);
    let (boveda, _) = f.vaults[0];
    let mut b = read_boveda(&f.env, &boveda);
    b.mint = Pubkey::new_unique();
    write_boveda(&mut f.env, boveda, &b);
    let rem = all(&f);
    assert_err(run(&mut f, USDC, rem), SolvexError::InvalidMint);
}

#[test]
fn rejects_an_inactive_destination_vault() {
    let mut f = fixture(&[10_000], 10 * USDC);
    let (boveda, _) = f.vaults[0];
    let mut b = read_boveda(&f.env, &boveda);
    b.estado = EstadoBoveda::Liberada;
    write_boveda(&mut f.env, boveda, &b);
    let rem = all(&f);
    assert_err(run(&mut f, USDC, rem), SolvexError::VaultNotActive);
}

#[test]
fn rejects_a_solar_exchange_destination() {
    let mut f = fixture(&[10_000], 10 * USDC);
    let (boveda, _) = f.vaults[0];
    let mut b = read_boveda(&f.env, &boveda);
    b.tipo = TipoBoveda::SolarExchange;
    write_boveda(&mut f.env, boveda, &b);
    let rem = all(&f);
    assert_err(run(&mut f, USDC, rem), SolvexError::InvalidVaultType);
}

#[test]
fn rejects_when_the_owner_is_not_a_member_of_the_destination() {
    let mut f = fixture(&[10_000], 10 * USDC);
    let (boveda, _) = f.vaults[0];
    let mut b = read_boveda(&f.env, &boveda);
    b.miembros = vec![member(Pubkey::new_unique(), 100 * USDC)];
    write_boveda(&mut f.env, boveda, &b);
    let rem = all(&f);
    assert_err(run(&mut f, USDC, rem), SolvexError::NotAMember);
}

#[test]
fn only_the_rule_owner_can_split() {
    // Attack: another wallet signs and points at the victim's rule and funds.
    let mut f = fixture(&[10_000], 10 * USDC);
    let attacker = funded_keypair(&mut f.env);
    let ix = repartir_ix(&f.env, attacker.pubkey(), f.regla, f.owner_ata, USDC, all(&f));
    let res = send(&mut f.env, ix, &[&attacker]);
    assert!(res.is_err());
    assert_eq!(token_balance(&f.env, &f.owner_ata), 10 * USDC);
    assert_eq!(token_balance(&f.env, &f.vaults[0].1), 0);
}
