#![allow(clippy::result_large_err)]
mod common;
use common::*;
use solana_sdk::{pubkey::Pubkey, signature::Keypair, signer::Signer};
use solvex::SolvexError;

struct G { env: Env, boveda: Pubkey, vault_ata: Pubkey, dest: Pubkey, m: Vec<(Keypair, Pubkey)> }
fn group(n: usize, cuotas: &[u64]) -> G {
    let mut env = setup();
    let m: Vec<(Keypair, Pubkey)> = (0..n).map(|_| funded_member(&mut env, 1000 * USDC)).collect();
    let members = m.iter().zip(cuotas).map(|((k, _), c)| member(k.pubkey(), *c * USDC)).collect();
    let dest = Pubkey::new_unique();
    set_ata(&mut env, dest, 0);
    let (boveda, vault_ata) = seed_split(&mut env, m[0].0.pubkey(), dest, members);
    G { env, boveda, vault_ata, dest, m }
}
fn pay(g: &mut G, who: usize, amt: u64) {
    let (kp, a) = (&g.m[who].0, g.m[who].1);
    let ix = aportar_ix(&g.env, g.boveda, &kp.pubkey(), a, amt * USDC);
    send(&mut g.env, ix, &[kp]).unwrap();
}
fn recurring(g: &mut G) {
    let mut b = read_boveda(&g.env, &g.boveda);
    b.periodo = 30 * 86_400;
    b.modo_excedente = ModoExcedente::SaldoFavor;
    write_boveda(&mut g.env, g.boveda, &b);
}

/// P1: recurring period 2, carried credit is double counted by pool_covered.
/// Pool is "covered" with the vault short of monto_meta: liberar -> InsufficientFunds
/// and cancelar -> PoolComplete, so the vault is stuck (neither can run).
#[test]
fn probe_recurring_carried_credit_double_counted_locks_vault() {
    let mut g = group(3, &[100, 100, 100]);
    recurring(&mut g);
    pay(&mut g, 0, 100); pay(&mut g, 1, 130); pay(&mut g, 2, 100);
    set_clock(&mut g.env, T0 + 1001);
    let ix = liberar_ix(&g.env, g.boveda, g.dest);
    send(&mut g.env, ix, &[]).unwrap(); // period 1 ok; 30 carried as B saldo_favor
    // period 2: A 100, B 70, C only 70 (30 short). vault holds 270 < 300.
    pay(&mut g, 0, 100); pay(&mut g, 1, 70); pay(&mut g, 2, 70);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 270 * USDC);
    let b = read_boveda(&g.env, &g.boveda);
    set_clock(&mut g.env, b.vencimiento + 3 * 86_400 + 1);
    let ix = liberar_ix(&g.env, g.boveda, g.dest);
    let r = send(&mut g.env, ix, &[]);
    println!("liberar: {:?}", r.as_ref().err().and_then(error_code));
    let ix = cancelar_ix(g.boveda, &g.m[0].0.pubkey());
    let r2 = send(&mut g.env, ix, &[&g.m[0].0]);
    println!("cancelar: {:?}", r2.as_ref().err().and_then(error_code));
    // Expected after fix: liberar fails ReleaseConditionsNotMet AND cancelar succeeds.
    assert!(r2.is_ok(), "stuck: cannot release (short) and cannot cancel (pool 'complete')");
}

/// P2: recurring vault cancelled in period 2: carried saldo_favor tokens are never refundable.
#[test]
fn probe_recurring_cancel_strands_carried_funds() {
    let mut g = group(3, &[100, 100, 100]);
    recurring(&mut g);
    pay(&mut g, 0, 100); pay(&mut g, 1, 130); pay(&mut g, 2, 100);
    set_clock(&mut g.env, T0 + 1001);
    let ix = liberar_ix(&g.env, g.boveda, g.dest);
    send(&mut g.env, ix, &[]).unwrap();
    let b = read_boveda(&g.env, &g.boveda);
    set_clock(&mut g.env, b.vencimiento + 3 * 86_400 + 1);
    let ix = cancelar_ix(g.boveda, &g.m[0].0.pubkey());
    send(&mut g.env, ix, &[&g.m[0].0]).unwrap();
    for i in 0..3 {
        let w = g.m[i].0.pubkey();
        let ix = reembolsar_ix(&g.env, g.boveda, w);
        send(&mut g.env, ix, &[]).unwrap();
    }
    assert_eq!(token_balance(&g.env, &g.vault_ata), 0, "B's 30 USDC credit stranded in cancelled vault");
}

/// P3: D3 accounting invariant with several debtors/creditors (expected to PASS).
#[test]
fn probe_d3_invariant_multi() {
    let mut g = group(4, &[100, 100, 100, 100]);
    recurring(&mut g);
    pay(&mut g, 0, 50); pay(&mut g, 1, 70); pay(&mut g, 2, 160); pay(&mut g, 3, 140);
    set_clock(&mut g.env, T0 + 1001);
    let ix = liberar_ix(&g.env, g.boveda, g.dest);
    send(&mut g.env, ix, &[]).unwrap();
    let b = read_boveda(&g.env, &g.boveda);
    let net: u64 = b.miembros.iter().map(|m| m.saldo_favor + m.aportado).sum::<u64>()
        - b.miembros.iter().map(|m| m.deuda).sum::<u64>();
    assert_eq!(net, token_balance(&g.env, &g.vault_ata));
    assert_eq!(b.total_aportado, token_balance(&g.env, &g.vault_ata));
}

/// P4: attack matrix on token accounts (expected: all rejected).
#[test]
fn probe_wrong_accounts_rejected() {
    let mut g = group(3, &[100, 100, 100]);
    pay(&mut g, 0, 100); pay(&mut g, 1, 130); pay(&mut g, 2, 100);
    set_clock(&mut g.env, T0 + 1001);
    let attacker = Pubkey::new_unique();
    let att_ata = set_ata(&mut g.env, attacker, 0);
    // liberar: destinatario_ata = attacker ATA
    let mut ix = liberar_ix(&g.env, g.boveda, g.dest);
    ix.accounts[4].pubkey = att_ata;
    assert!(send(&mut g.env, ix, &[]).is_err());
    // liberar: Token-2022 program id
    let mut ix = liberar_ix(&g.env, g.boveda, g.dest);
    ix.accounts[6].pubkey = anchor_spl::token_2022::ID;
    assert!(send(&mut g.env, ix, &[]).is_err());
    // fake boveda owned by system program
    let fake = Pubkey::new_unique();
    let mut ix = liberar_ix(&g.env, g.boveda, g.dest);
    ix.accounts[1].pubkey = fake;
    assert!(send(&mut g.env, ix, &[]).is_err());
    // reintegrar after release: redirect member refund to attacker ATA
    let ix = liberar_ix(&g.env, g.boveda, g.dest);
    send(&mut g.env, ix, &[]).unwrap();
    let w = g.m[1].0.pubkey();
    let mut ix = reintegrar_ix(&g.env, g.boveda, w);
    ix.accounts[5].pubkey = att_ata;
    assert!(send(&mut g.env, ix, &[]).is_err());
    let ix = reintegrar_ix(&g.env, g.boveda, w);
    send(&mut g.env, ix, &[]).unwrap();
    let ix = reintegrar_ix(&g.env, g.boveda, w);
    assert_err(send(&mut g.env, ix, &[]), SolvexError::AlreadyRefunded);
    assert_eq!(token_balance(&g.env, &g.vault_ata), 0);
}

/// P5: clock boundaries incl. dias_gracia = u16::MAX and negative-ish timestamps.
#[test]
fn probe_clock_boundaries() {
    let mut g = group(3, &[100, 100, 100]);
    let mut b = read_boveda(&g.env, &g.boveda);
    b.dias_gracia = u16::MAX;
    write_boveda(&mut g.env, g.boveda, &b);
    let dl = T0 + 1000 + (u16::MAX as i64) * 86_400;
    set_clock(&mut g.env, dl);
    let ix = cancelar_ix(g.boveda, &g.m[0].0.pubkey());
    assert_err(send(&mut g.env, ix, &[&g.m[0].0]), SolvexError::GracePeriodNotOver);
    set_clock(&mut g.env, dl + 1);
    let ix = cancelar_ix(g.boveda, &g.m[0].0.pubkey());
    send(&mut g.env, ix, &[&g.m[0].0]).unwrap();
    // reembolsar twice / liberar on cancelled
    let w = g.m[0].0.pubkey();
    let ix = reembolsar_ix(&g.env, g.boveda, w);
    send(&mut g.env, ix, &[]).unwrap();
    let ix = reembolsar_ix(&g.env, g.boveda, w);
    assert_err(send(&mut g.env, ix, &[]), SolvexError::AlreadyRefunded);
    let ix = liberar_ix(&g.env, g.boveda, g.dest);
    assert_err(send(&mut g.env, ix, &[]), SolvexError::VaultNotActive);
}
