//! `aprobar_destinatario`: the change applies only when EVERY member approved.

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::{pubkey::Pubkey, signature::Keypair, signer::Signer};
use solvex::SolvexError;

struct Group {
    env: Env,
    boveda: Pubkey,
    vault_ata: Pubkey,
    recipient: Pubkey,
    recipient_ata: Pubkey,
    m: Vec<(Keypair, Pubkey)>,
}

fn group() -> Group {
    let mut env = setup();
    let m: Vec<(Keypair, Pubkey)> = (0..3).map(|_| funded_member(&mut env, 500 * USDC)).collect();
    let members = m.iter().map(|(k, _)| member(k.pubkey(), 100 * USDC)).collect();
    let recipient = Pubkey::new_unique();
    let recipient_ata = set_ata(&mut env, recipient, 0);
    let (boveda, vault_ata) = seed_split(&mut env, m[0].0.pubkey(), recipient, members);
    Group { env, boveda, vault_ata, recipient, recipient_ata, m }
}

fn propose(g: &mut Group, who: usize, new: Pubkey) {
    let ix = proponer_ix(g.boveda, &g.m[who].0.pubkey(), new);
    send(&mut g.env, ix, &[&g.m[who].0]).unwrap();
}

fn approve(g: &mut Group, who: usize) -> Result<(), litesvm::types::FailedTransactionMetadata> {
    let ix = aprobar_ix(g.boveda, &g.m[who].0.pubkey());
    send(&mut g.env, ix, &[&g.m[who].0])
}

#[test]
fn applies_only_after_every_member_approved() {
    let mut g = group();
    let new = Pubkey::new_unique();
    propose(&mut g, 0, new);

    approve(&mut g, 1).unwrap();
    let b = read_boveda(&g.env, &g.boveda);
    assert_eq!(b.destinatario, g.recipient, "2 of 3 is not unanimity");
    assert_eq!(b.destinatario_propuesto, Some(new));
    let approvals: Vec<bool> = b.miembros.iter().map(|m| m.aprobo_destinatario).collect();
    assert_eq!(approvals, vec![true, true, false]);

    approve(&mut g, 2).unwrap();
    let b = read_boveda(&g.env, &g.boveda);
    assert_eq!(b.destinatario, new);
    assert_eq!(b.destinatario_propuesto, None);
    assert!(b.miembros.iter().all(|m| !m.aprobo_destinatario), "approvals are cleared");
}

#[test]
fn rejects_non_member() {
    // Attack: an outsider tries to push the change over the line.
    let mut g = group();
    propose(&mut g, 0, Pubkey::new_unique());
    let outsider = funded_keypair(&mut g.env);
    let ix = aprobar_ix(g.boveda, &outsider.pubkey());
    assert_err(send(&mut g.env, ix, &[&outsider]), SolvexError::NotAMember);
    assert_eq!(read_boveda(&g.env, &g.boveda).destinatario, g.recipient);
}

#[test]
fn rejects_without_pending_change() {
    let mut g = group();
    assert_err(approve(&mut g, 1), SolvexError::NoPendingRecipientChange);
}

#[test]
fn rejects_double_approval() {
    let mut g = group();
    propose(&mut g, 0, Pubkey::new_unique());
    // The proposer already counts as approved.
    assert_err(approve(&mut g, 0), SolvexError::AlreadyApproved);
    approve(&mut g, 1).unwrap();
    assert_err(approve(&mut g, 1), SolvexError::AlreadyApproved);
}

#[test]
fn attack_diverted_recipient_without_unanimity_still_pays_the_original() {
    // A member proposes their own wallet and tries to release after partial approvals.
    let mut g = group();
    let attacker = g.m[0].0.pubkey();
    let attacker_ata = g.m[0].1;
    propose(&mut g, 0, attacker);
    approve(&mut g, 1).unwrap(); // 2 of 3

    // Fully funded and due.
    for i in 0..3 {
        let (kp, ata) = (&g.m[i].0, g.m[i].1);
        let ix = aportar_ix(&g.env, g.boveda, &kp.pubkey(), ata, 100 * USDC);
        send(&mut g.env, ix, &[kp]).unwrap();
    }
    set_clock(&mut g.env, T0 + 1001);
    let before = token_balance(&g.env, &attacker_ata);

    // Passing the attacker as destinatario is rejected by the has_one constraint.
    let ix = liberar_ix(&g.env, g.boveda, attacker);
    assert!(send(&mut g.env, ix, &[]).is_err());
    assert_eq!(token_balance(&g.env, &g.vault_ata), 300 * USDC);

    // The honest release pays the original recipient.
    let ix = liberar_ix(&g.env, g.boveda, g.recipient);
    send(&mut g.env, ix, &[]).unwrap();
    assert_eq!(token_balance(&g.env, &g.recipient_ata), 300 * USDC);
    assert_eq!(token_balance(&g.env, &attacker_ata), before);
}
