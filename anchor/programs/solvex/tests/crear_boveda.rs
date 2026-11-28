//! `crear_boveda`: happy paths per vault type and one test per `require!`.

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::{pubkey::Pubkey, signer::Signer};
use solvex::{CrearBovedaArgs, SolvexError};

fn split_args(env: &Env) -> CrearBovedaArgs {
    let creador = env.user.pubkey();
    CrearBovedaArgs {
        id: 7,
        tipo: TipoBoveda::SolarSplit,
        nombre: "Depto 3B".to_string(),
        destinatario: Pubkey::new_unique(),
        monto_meta: 300 * USDC,
        vencimiento: T0 + 1000,
        dias_gracia: 3,
        periodo: 0,
        modo_excedente: ModoExcedente::Reintegrar,
        miembros: vec![
            NuevoMiembro { wallet: creador, cuota: 100 * USDC },
            NuevoMiembro { wallet: Pubkey::new_unique(), cuota: 100 * USDC },
            NuevoMiembro { wallet: Pubkey::new_unique(), cuota: 100 * USDC },
        ],
        agente: Pubkey::default(),
        destinos_permitidos: vec![],
        monto_maximo: 0,
    }
}

fn vault_args(env: &Env) -> CrearBovedaArgs {
    let creador = env.user.pubkey();
    CrearBovedaArgs {
        tipo: TipoBoveda::SolarVault,
        nombre: "Viaje".to_string(),
        destinatario: creador,
        monto_meta: 500 * USDC,
        miembros: vec![NuevoMiembro { wallet: creador, cuota: 500 * USDC }],
        ..split_args(env)
    }
}

fn exchange_args(env: &Env) -> CrearBovedaArgs {
    let creador = env.user.pubkey();
    CrearBovedaArgs {
        tipo: TipoBoveda::SolarExchange,
        nombre: "Cobros".to_string(),
        destinatario: creador,
        monto_meta: 0,
        vencimiento: 0,
        miembros: vec![NuevoMiembro { wallet: creador, cuota: 0 }],
        agente: Pubkey::new_unique(),
        destinos_permitidos: vec![creador],
        monto_maximo: 1_000 * USDC,
        ..split_args(env)
    }
}

fn crear(env: &mut Env, args: CrearBovedaArgs) -> (Result<(), litesvm::types::FailedTransactionMetadata>, Pubkey) {
    let creador = env.user.pubkey();
    let boveda = boveda_pda(&creador, args.id).0;
    let ix = ix(
        accounts::CrearBoveda {
            creador,
            boveda,
            politica: politica_pda(&boveda).0,
            mint: env.mint,
            boveda_ata: ata(&boveda, &env.mint),
            token_program: TOKEN_PROGRAM,
            associated_token_program: ATA_PROGRAM,
            system_program: SYSTEM_PROGRAM,
        },
        instruction::CrearBoveda { args },
    );
    (send(env, ix, &[]), boveda)
}

fn fails(args_fn: impl FnOnce(&mut CrearBovedaArgs), expected: SolvexError) {
    let mut env = setup();
    let mut args = split_args(&env);
    args_fn(&mut args);
    let (res, _) = crear(&mut env, args);
    assert_err(res, expected);
}

#[test]
fn creates_solar_split() {
    let mut env = setup();
    let args = split_args(&env);
    let (res, boveda) = crear(&mut env, args.clone());
    res.unwrap();

    let b = read_boveda(&env, &boveda);
    assert_eq!(b.creador, env.user.pubkey());
    assert_eq!(b.id, 7);
    assert_eq!(b.tipo, TipoBoveda::SolarSplit);
    assert_eq!(b.estado, EstadoBoveda::Activa);
    assert_eq!(b.nombre, "Depto 3B");
    assert_eq!(b.mint, env.mint);
    assert_eq!(b.destinatario, args.destinatario);
    assert_eq!(b.monto_meta, 300 * USDC);
    assert_eq!(b.vencimiento, T0 + 1000);
    assert_eq!(b.dias_gracia, 3);
    assert_eq!(b.periodo, 0);
    assert_eq!(b.modo_excedente, ModoExcedente::Reintegrar);
    assert_eq!(b.total_aportado, 0);
    assert_eq!(b.destinatario_propuesto, None);
    assert_eq!(b.bump, boveda_pda(&env.user.pubkey(), 7).1);
    assert_eq!(b.miembros.len(), 3);
    for (m, a) in b.miembros.iter().zip(&args.miembros) {
        assert_eq!(m, &member(a.wallet, a.cuota));
    }

    // Politica is created and the vault ATA exists, empty, owned by the vault.
    let (pol_addr, pol_bump) = politica_pda(&boveda);
    let p = read_politica(&env, &pol_addr);
    assert_eq!(p.boveda, boveda);
    assert_eq!(p.agente, Pubkey::default());
    assert!(p.destinos_permitidos.is_empty());
    assert_eq!(p.monto_maximo, 0);
    assert_eq!(p.bump, pol_bump);
    assert_eq!(token_balance(&env, &ata(&boveda, &env.mint)), 0);
}

#[test]
fn creates_solar_vault() {
    let mut env = setup();
    let args = vault_args(&env);
    let (res, boveda) = crear(&mut env, args);
    res.unwrap();
    let b = read_boveda(&env, &boveda);
    assert_eq!(b.tipo, TipoBoveda::SolarVault);
    assert_eq!(b.destinatario, env.user.pubkey());
    assert_eq!(b.monto_meta, 500 * USDC);
    assert_eq!(b.miembros, vec![member(env.user.pubkey(), 500 * USDC)]);
    assert_eq!(b.estado, EstadoBoveda::Activa);
}

#[test]
fn creates_solar_exchange_with_policy() {
    let mut env = setup();
    let args = exchange_args(&env);
    let (res, boveda) = crear(&mut env, args.clone());
    res.unwrap();
    let b = read_boveda(&env, &boveda);
    assert_eq!(b.tipo, TipoBoveda::SolarExchange);
    assert_eq!(b.monto_meta, 0);
    assert_eq!(b.vencimiento, 0);
    assert_eq!(b.miembros, vec![member(env.user.pubkey(), 0)]);
    let p = read_politica(&env, &politica_pda(&boveda).0);
    assert_eq!(p.agente, args.agente);
    assert_eq!(p.destinos_permitidos, args.destinos_permitidos);
    assert_eq!(p.monto_maximo, 1_000 * USDC);
}

#[test]
fn creates_recurring_split_with_saldo_favor() {
    let mut env = setup();
    let mut args = split_args(&env);
    args.periodo = 30 * 86_400;
    args.modo_excedente = ModoExcedente::SaldoFavor;
    let (res, boveda) = crear(&mut env, args);
    res.unwrap();
    let b = read_boveda(&env, &boveda);
    assert_eq!(b.periodo, 30 * 86_400);
    assert_eq!(b.modo_excedente, ModoExcedente::SaldoFavor);
}

#[test]
fn rejects_long_name() {
    fails(|a| a.nombre = "x".repeat(33), SolvexError::NameTooLong);
}

#[test]
fn accepts_name_of_exactly_32_bytes() {
    let mut env = setup();
    let mut args = split_args(&env);
    args.nombre = "x".repeat(32);
    crear(&mut env, args).0.unwrap();
}

#[test]
fn rejects_more_than_four_allowed_destinations() {
    fails(
        |a| a.destinos_permitidos = (0..5).map(|_| Pubkey::new_unique()).collect(),
        SolvexError::TooManyAllowedDestinations,
    );
}

#[test]
fn rejects_no_members() {
    fails(|a| a.miembros = vec![], SolvexError::NoMembers);
}

#[test]
fn rejects_more_than_ten_members() {
    fails(
        |a| {
            a.miembros = (0..11)
                .map(|_| NuevoMiembro { wallet: Pubkey::new_unique(), cuota: 30 * USDC })
                .collect();
            a.monto_meta = 330 * USDC;
        },
        SolvexError::TooManyMembers,
    );
}

#[test]
fn rejects_duplicate_member() {
    fails(
        |a| {
            let dup = a.miembros[0].wallet;
            a.miembros[1].wallet = dup;
        },
        SolvexError::DuplicateMember,
    );
}

#[test]
fn rejects_default_recipient() {
    fails(|a| a.destinatario = Pubkey::default(), SolvexError::InvalidRecipient);
}

#[test]
fn rejects_negative_period() {
    fails(
        |a| {
            a.periodo = -1;
            a.modo_excedente = ModoExcedente::SaldoFavor;
        },
        SolvexError::InvalidPeriod,
    );
}

#[test]
fn rejects_reintegrar_with_recurring_period() {
    fails(
        |a| {
            a.periodo = 86_400;
            a.modo_excedente = ModoExcedente::Reintegrar;
        },
        SolvexError::InvalidPeriod,
    );
}

#[test]
fn rejects_saldo_favor_without_period() {
    fails(|a| a.modo_excedente = ModoExcedente::SaldoFavor, SolvexError::InvalidPeriod);
}

#[test]
fn rejects_zero_quota() {
    fails(
        |a| {
            a.miembros[1].cuota = 0;
            a.miembros[2].cuota = 200 * USDC;
        },
        SolvexError::InvalidQuota,
    );
}

#[test]
fn rejects_quota_sum_mismatch() {
    fails(|a| a.monto_meta = 301 * USDC, SolvexError::QuotaSumMismatch);
}

#[test]
fn rejects_quota_sum_overflow() {
    fails(
        |a| {
            a.miembros[0].cuota = u64::MAX;
            a.miembros[1].cuota = 1;
        },
        SolvexError::MathOverflow,
    );
}

#[test]
fn rejects_split_due_date_not_in_future() {
    fails(|a| a.vencimiento = T0, SolvexError::InvalidDueDate);
}

#[test]
fn vault_rejects_extra_members() {
    let mut env = setup();
    let mut args = vault_args(&env);
    args.miembros.push(NuevoMiembro { wallet: Pubkey::new_unique(), cuota: 1 });
    assert_err(crear(&mut env, args).0, SolvexError::InvalidVaultType);
}

#[test]
fn vault_rejects_other_member_wallet() {
    let mut env = setup();
    let mut args = vault_args(&env);
    args.miembros[0].wallet = Pubkey::new_unique();
    assert_err(crear(&mut env, args).0, SolvexError::InvalidVaultType);
}

#[test]
fn vault_rejects_recipient_other_than_creator() {
    let mut env = setup();
    let mut args = vault_args(&env);
    args.destinatario = Pubkey::new_unique();
    assert_err(crear(&mut env, args).0, SolvexError::InvalidRecipient);
}

#[test]
fn vault_rejects_zero_goal() {
    let mut env = setup();
    let mut args = vault_args(&env);
    args.monto_meta = 0;
    args.miembros[0].cuota = 0;
    assert_err(crear(&mut env, args).0, SolvexError::InvalidQuota);
}

#[test]
fn vault_rejects_quota_different_from_goal() {
    let mut env = setup();
    let mut args = vault_args(&env);
    args.miembros[0].cuota = 499 * USDC;
    assert_err(crear(&mut env, args).0, SolvexError::QuotaSumMismatch);
}

#[test]
fn vault_rejects_past_due_date() {
    let mut env = setup();
    let mut args = vault_args(&env);
    args.vencimiento = T0 - 1;
    assert_err(crear(&mut env, args).0, SolvexError::InvalidDueDate);
}

#[test]
fn exchange_rejects_extra_members() {
    let mut env = setup();
    let mut args = exchange_args(&env);
    args.miembros.push(NuevoMiembro { wallet: Pubkey::new_unique(), cuota: 0 });
    assert_err(crear(&mut env, args).0, SolvexError::InvalidVaultType);
}

#[test]
fn exchange_rejects_non_creator_member() {
    let mut env = setup();
    let mut args = exchange_args(&env);
    args.miembros[0].wallet = Pubkey::new_unique();
    assert_err(crear(&mut env, args).0, SolvexError::InvalidVaultType);
}

#[test]
fn exchange_rejects_nonzero_goal() {
    let mut env = setup();
    let mut args = exchange_args(&env);
    args.monto_meta = 1;
    assert_err(crear(&mut env, args).0, SolvexError::InvalidAmount);
}
