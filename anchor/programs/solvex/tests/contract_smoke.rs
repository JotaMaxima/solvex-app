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
fn aportar_returns_not_implemented() {
    let mut env = setup();
    let miembro = env.user.pubkey();
    let boveda = set_boveda(&mut env, miembro, Pubkey::new_unique());
    let miembro_ata = set_ata(&mut env, miembro, 1_000_000);
    let accounts = accounts::Aportar {
        miembro,
        boveda,
        mint: env.mint,
        boveda_ata: ata(&boveda, &env.mint),
        miembro_ata,
        token_program: TOKEN_PROGRAM,
    };
    let ix = ix(accounts, instruction::Aportar { monto: 1 });
    assert_not_implemented(&mut env, ix, &[]);
}

#[test]
fn liberar_returns_not_implemented() {
    let mut env = setup();
    let destinatario = Pubkey::new_unique();
    let boveda = set_boveda(&mut env, Pubkey::new_unique(), destinatario);
    let destinatario_ata = set_ata(&mut env, destinatario, 0);
    let accounts = accounts::Liberar {
        ejecutor: env.user.pubkey(),
        boveda,
        mint: env.mint,
        destinatario,
        boveda_ata: ata(&boveda, &env.mint),
        destinatario_ata,
        token_program: TOKEN_PROGRAM,
    };
    let ix = ix(accounts, instruction::Liberar {});
    assert_not_implemented(&mut env, ix, &[]);
}

#[test]
fn reintegrar_excedente_returns_not_implemented() {
    let mut env = setup();
    let miembro = Pubkey::new_unique();
    let boveda = set_boveda(&mut env, miembro, Pubkey::new_unique());
    let miembro_ata = set_ata(&mut env, miembro, 0);
    let accounts = accounts::ReintegrarExcedente {
        ejecutor: env.user.pubkey(),
        boveda,
        mint: env.mint,
        miembro,
        boveda_ata: ata(&boveda, &env.mint),
        miembro_ata,
        token_program: TOKEN_PROGRAM,
    };
    let ix = ix(accounts, instruction::ReintegrarExcedente {});
    assert_not_implemented(&mut env, ix, &[]);
}

#[test]
fn cancelar_returns_not_implemented() {
    let mut env = setup();
    let miembro = env.user.pubkey();
    let boveda = set_boveda(&mut env, miembro, Pubkey::new_unique());
    let ix = ix(accounts::Cancelar { miembro, boveda }, instruction::Cancelar {});
    assert_not_implemented(&mut env, ix, &[]);
}

#[test]
fn reembolsar_returns_not_implemented() {
    let mut env = setup();
    let miembro = Pubkey::new_unique();
    let boveda = set_boveda(&mut env, miembro, Pubkey::new_unique());
    let miembro_ata = set_ata(&mut env, miembro, 0);
    let accounts = accounts::Reembolsar {
        ejecutor: env.user.pubkey(),
        boveda,
        mint: env.mint,
        miembro,
        boveda_ata: ata(&boveda, &env.mint),
        miembro_ata,
        token_program: TOKEN_PROGRAM,
    };
    let ix = ix(accounts, instruction::Reembolsar {});
    assert_not_implemented(&mut env, ix, &[]);
}

#[test]
fn retirar_returns_not_implemented() {
    let mut env = setup();
    let creador = env.user.pubkey();
    let boveda = set_boveda(&mut env, creador, creador);
    let creador_ata = set_ata(&mut env, creador, 0);
    let accounts = accounts::Retirar {
        creador,
        boveda,
        mint: env.mint,
        boveda_ata: ata(&boveda, &env.mint),
        creador_ata,
        token_program: TOKEN_PROGRAM,
    };
    let ix = ix(accounts, instruction::Retirar { monto: 1 });
    assert_not_implemented(&mut env, ix, &[]);
}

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

#[test]
fn proponer_destinatario_returns_not_implemented() {
    let mut env = setup();
    let miembro = env.user.pubkey();
    let boveda = set_boveda(&mut env, miembro, Pubkey::new_unique());
    let ix = ix(
        accounts::ProponerDestinatario { miembro, boveda },
        instruction::ProponerDestinatario { nuevo_destinatario: Pubkey::new_unique() },
    );
    assert_not_implemented(&mut env, ix, &[]);
}

#[test]
fn aprobar_destinatario_returns_not_implemented() {
    let mut env = setup();
    let miembro = env.user.pubkey();
    let boveda = set_boveda(&mut env, miembro, Pubkey::new_unique());
    let ix = ix(
        accounts::AprobarDestinatario { miembro, boveda },
        instruction::AprobarDestinatario {},
    );
    assert_not_implemented(&mut env, ix, &[]);
}

// ---------------------------------------------------------------------------
// ReglaReparto
// ---------------------------------------------------------------------------

#[test]
fn crear_regla_returns_not_implemented() {
    let mut env = setup();
    let owner = env.user.pubkey();
    let accounts = accounts::CrearRegla {
        owner,
        regla: regla_pda(&owner).0,
        mint: env.mint,
        system_program: SYSTEM_PROGRAM,
    };
    let destinos = vec![DestinoReparto { destino: Pubkey::new_unique(), bps: 10_000 }];
    let ix = ix(accounts, instruction::CrearRegla { destinos });
    assert_not_implemented(&mut env, ix, &[]);
}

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

#[test]
fn crear_acuerdo_returns_not_implemented() {
    let mut env = setup();
    let pagador = env.user.pubkey();
    let cobrador = Pubkey::new_unique();
    let boveda = set_boveda(&mut env, cobrador, cobrador);
    let politica = set_politica(&mut env, boveda, Pubkey::new_unique());
    let pagador_ata = set_ata(&mut env, pagador, 1_000_000);
    let args = solvex::CrearAcuerdoArgs {
        id: 9,
        monto: 1,
        moneda_origen: "EUR".to_string(),
        moneda_destino: "ARS".to_string(),
        plazo: 0,
    };
    let acuerdo = acuerdo_pda(&pagador, args.id).0;
    let accounts = accounts::CrearAcuerdo {
        pagador,
        cobrador,
        boveda,
        politica,
        acuerdo,
        mint: env.mint,
        pagador_ata,
        escrow_ata: ata(&acuerdo, &env.mint),
        token_program: TOKEN_PROGRAM,
        associated_token_program: ATA_PROGRAM,
        system_program: SYSTEM_PROGRAM,
    };
    let ix = ix(accounts, instruction::CrearAcuerdo { args });
    assert_not_implemented(&mut env, ix, &[]);
}

#[test]
fn aceptar_acuerdo_returns_not_implemented() {
    let mut env = setup();
    let cobrador = env.user.pubkey();
    let acuerdo = set_acuerdo(&mut env, Pubkey::new_unique(), cobrador, Pubkey::new_unique());
    let ix = ix(accounts::AceptarAcuerdo { cobrador, acuerdo }, instruction::AceptarAcuerdo {});
    assert_not_implemented(&mut env, ix, &[]);
}

#[test]
fn ejecutar_ruta_returns_not_implemented() {
    let mut env = setup();
    let agente = env.user.pubkey();
    let cobrador = Pubkey::new_unique();
    let boveda = set_boveda(&mut env, cobrador, cobrador);
    let politica = set_politica(&mut env, boveda, agente);
    let acuerdo = set_acuerdo(&mut env, Pubkey::new_unique(), cobrador, politica);
    let ix = ix(
        accounts::EjecutarRuta { agente, politica, acuerdo },
        instruction::EjecutarRuta { ruta_id: "sepa-eurc-usdc".to_string(), destino: cobrador },
    );
    assert_not_implemented(&mut env, ix, &[]);
}

#[test]
fn confirmar_entrega_returns_not_implemented() {
    let mut env = setup();
    let cobrador = env.user.pubkey();
    let pagador = funded_keypair(&mut env).pubkey();
    let acuerdo = set_acuerdo(&mut env, pagador, cobrador, Pubkey::new_unique());
    let destino = cobrador;
    let destino_ata = set_ata(&mut env, destino, 0);
    let accounts = accounts::ConfirmarEntrega {
        cobrador,
        pagador,
        acuerdo,
        mint: env.mint,
        escrow_ata: ata(&acuerdo, &env.mint),
        destino,
        destino_ata,
        regla: None,
        token_program: TOKEN_PROGRAM,
    };
    let ix = ix(accounts, instruction::ConfirmarEntrega {});
    assert_not_implemented(&mut env, ix, &[]);
}

#[test]
fn reembolsar_acuerdo_returns_not_implemented() {
    let mut env = setup();
    let pagador = funded_keypair(&mut env).pubkey();
    let acuerdo = set_acuerdo(&mut env, pagador, Pubkey::new_unique(), Pubkey::new_unique());
    let pagador_ata = set_ata(&mut env, pagador, 0);
    let accounts = accounts::ReembolsarAcuerdo {
        ejecutor: env.user.pubkey(),
        pagador,
        acuerdo,
        mint: env.mint,
        escrow_ata: ata(&acuerdo, &env.mint),
        pagador_ata,
        token_program: TOKEN_PROGRAM,
    };
    let ix = ix(accounts, instruction::ReembolsarAcuerdo {});
    assert_not_implemented(&mut env, ix, &[]);
}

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
