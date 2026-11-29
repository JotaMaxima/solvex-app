//! `proponer_destinatario`: a member proposes a new recipient; the proposer counts as the
//! first approval and a single-member group applies the change immediately.

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::{pubkey::Pubkey, signature::Keypair, signer::Signer};
use solvex::SolvexError;

struct Group {
    env: Env,
    boveda: Pubkey,
    recipient: Pubkey,
    m: Vec<Keypair>,
}

fn group(n: usize) -> Group {
    let mut env = setup();
    let m: Vec<Keypair> = (0..n).map(|_| funded_keypair(&mut env)).collect();
    let members = m.iter().map(|k| member(k.pubkey(), 100 * USDC)).collect();
    let recipient = Pubkey::new_unique();
    let (boveda, _) = seed_split(&mut env, m[0].pubkey(), recipient, members);
    Group { env, boveda, recipient, m }
}

#[test]
fn proposal_is_pending_with_only_the_proposer_approved() {
    let mut g = group(3);
    let new = Pubkey::new_unique();
    let ix = proponer_ix(g.boveda, &g.m[1].pubkey(), new);
    send(&mut g.env, ix, &[&g.m[1]]).unwrap();

    let b = read_boveda(&g.env, &g.boveda);
    assert_eq!(b.destinatario_propuesto, Some(new));
    assert_eq!(b.destinatario, g.recipient, "recipient must not change before unanimity");
    let approvals: Vec<bool> = b.miembros.iter().map(|m| m.aprobo_destinatario).collect();
    assert_eq!(approvals, vec![false, true, false]);
}

#[test]
fn proposal_resets_stale_approvals() {
    let mut g = group(3);
    let mut b = read_boveda(&g.env, &g.boveda);
    b.miembros[0].aprobo_destinatario = true;
    b.miembros[2].aprobo_destinatario = true;
    write_boveda(&mut g.env, g.boveda, &b);

    let ix = proponer_ix(g.boveda, &g.m[1].pubkey(), Pubkey::new_unique());
    send(&mut g.env, ix, &[&g.m[1]]).unwrap();
    let approvals: Vec<bool> =
        read_boveda(&g.env, &g.boveda).miembros.iter().map(|m| m.aprobo_destinatario).collect();
    assert_eq!(approvals, vec![false, true, false]);
}

#[test]
fn single_member_group_applies_immediately() {
    let mut g = group(1);
    let new = Pubkey::new_unique();
    let ix = proponer_ix(g.boveda, &g.m[0].pubkey(), new);
    send(&mut g.env, ix, &[&g.m[0]]).unwrap();

    let b = read_boveda(&g.env, &g.boveda);
    assert_eq!(b.destinatario, new);
    assert_eq!(b.destinatario_propuesto, None);
    assert!(!b.miembros[0].aprobo_destinatario);
}

#[test]
fn rejects_non_member() {
    let mut g = group(3);
    let outsider = funded_keypair(&mut g.env);
    let ix = proponer_ix(g.boveda, &outsider.pubkey(), Pubkey::new_unique());
    assert_err(send(&mut g.env, ix, &[&outsider]), SolvexError::NotAMember);
    assert_eq!(read_boveda(&g.env, &g.boveda).destinatario_propuesto, None);
}

#[test]
fn rejects_inactive_vault() {
    let mut g = group(3);
    let mut b = read_boveda(&g.env, &g.boveda);
    b.estado = EstadoBoveda::Liberada;
    write_boveda(&mut g.env, g.boveda, &b);
    let ix = proponer_ix(g.boveda, &g.m[0].pubkey(), Pubkey::new_unique());
    assert_err(send(&mut g.env, ix, &[&g.m[0]]), SolvexError::VaultNotActive);
}

#[test]
fn rejects_second_proposal_while_pending() {
    let mut g = group(3);
    let first = Pubkey::new_unique();
    let ix = proponer_ix(g.boveda, &g.m[0].pubkey(), first);
    send(&mut g.env, ix, &[&g.m[0]]).unwrap();
    let ix = proponer_ix(g.boveda, &g.m[1].pubkey(), Pubkey::new_unique());
    assert_err(send(&mut g.env, ix, &[&g.m[1]]), SolvexError::RecipientChangeAlreadyPending);
    assert_eq!(read_boveda(&g.env, &g.boveda).destinatario_propuesto, Some(first));
}

#[test]
fn rejects_default_pubkey() {
    let mut g = group(3);
    let ix = proponer_ix(g.boveda, &g.m[0].pubkey(), Pubkey::default());
    assert_err(send(&mut g.env, ix, &[&g.m[0]]), SolvexError::InvalidRecipient);
}

#[test]
fn rejects_current_recipient() {
    let mut g = group(3);
    let ix = proponer_ix(g.boveda, &g.m[0].pubkey(), g.recipient);
    assert_err(send(&mut g.env, ix, &[&g.m[0]]), SolvexError::InvalidRecipient);
}
