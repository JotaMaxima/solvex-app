//! Contract smoke tests (LiteSVM).
//!
//! One test per instruction. Each test builds accounts that satisfy every Anchor
//! constraint (seeds, bumps, `has_one`, signers, token mint/authority) and asserts the
//! instruction reaches its body and returns `SolvexError::NotImplemented` (6000).
//!
//! When owner A implements an instruction, its smoke test is replaced by real
//! behavior tests; reaching the body proves the frozen account layout is valid.

mod common;

use anchor_lang::Space;
use common::*;
use litesvm::LiteSVM;
use solana_sdk::{pubkey::Pubkey, signer::Signer, instruction::Instruction, signature::Keypair};

fn assert_not_implemented(env: &mut Env, ix: Instruction, extra: &[&Keypair]) {
    match send(env, ix, extra) {
        Ok(()) => panic!("instruction succeeded; expected NotImplemented"),
        Err(f) => assert_eq!(error_code(&f), Some(6000), "logs:\n{}", f.meta.logs.join("\n")),
    }
}

// ---------------------------------------------------------------------------
// Boveda
// ---------------------------------------------------------------------------

#[test]
fn cerrar_boveda_returns_not_implemented() {
    let mut env = setup();
    let creador = env.user.pubkey();
    let boveda = set_boveda(&mut env, creador, Pubkey::new_unique());
    let politica = set_politica(&mut env, boveda, Pubkey::default());
    let accounts = accounts::CerrarBoveda {
        creador,
        boveda,
        politica,
        mint: env.mint,
        boveda_ata: ata(&boveda, &env.mint),
        token_program: TOKEN_PROGRAM,
    };
    let ix = ix(accounts, instruction::CerrarBoveda {});
    assert_not_implemented(&mut env, ix, &[]);
}

// ---------------------------------------------------------------------------
// ReglaReparto
// ---------------------------------------------------------------------------

#[test]
fn repartir_cobro_returns_not_implemented() {
    let mut env = setup();
    let owner = env.user.pubkey();
    let regla = set_regla(&mut env, owner);
    let owner_ata = set_ata(&mut env, owner, 1_000_000);
    let accounts = accounts::RepartirCobro {
        owner,
        regla,
        mint: env.mint,
        owner_ata,
        token_program: TOKEN_PROGRAM,
    };
    let ix = ix(accounts, instruction::RepartirCobro { monto: 1 });
    assert_not_implemented(&mut env, ix, &[]);
}

#[test]
fn cerrar_regla_returns_not_implemented() {
    let mut env = setup();
    let owner = env.user.pubkey();
    let regla = set_regla(&mut env, owner);
    let ix = ix(accounts::CerrarRegla { owner, regla }, instruction::CerrarRegla {});
    assert_not_implemented(&mut env, ix, &[]);
}

// ---------------------------------------------------------------------------
// Acuerdo (SolarExchange)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Account sizes (rent table in the README is derived from these)
// ---------------------------------------------------------------------------

#[test]
fn account_sizes_are_known() {
    let sizes = [
        ("Boveda", 8 + Boveda::INIT_SPACE),
        ("ReglaReparto", 8 + ReglaReparto::INIT_SPACE),
        ("Acuerdo", 8 + Acuerdo::INIT_SPACE),
        ("Politica", 8 + Politica::INIT_SPACE),
    ];
    let svm = LiteSVM::new();
    for (name, size) in sizes {
        let rent = svm.minimum_balance_for_rent_exemption(size);
        println!("{name}: {size} bytes, rent {rent} lamports");
        assert!(size <= 10_240, "{name} exceeds the max size of a single CPI allocation");
    }
}
