//! Contract smoke tests (LiteSVM).
//!
//! One test per instruction. Each test builds accounts that satisfy every Anchor
//! constraint (seeds, bumps, `has_one`, signers, token mint/authority) and asserts the
//! instruction reaches its body and returns `SolvexError::NotImplemented` (6000).
//!
//! When owner A implements an instruction, its smoke test is replaced by real
//! behavior tests; reaching the body proves the frozen account layout is valid.

use anchor_lang::{AccountSerialize, InstructionData, Space, ToAccountMetas};
use litesvm::LiteSVM;
use solana_program_option::COption;
use solana_program_pack::Pack;
use solana_sdk::{
    account::Account,
    instruction::Instruction,
    pubkey::Pubkey,
    signature::Keypair,
    signer::Signer,
    transaction::Transaction,
};
use solvex::{accounts, instruction, state::*, BOVEDA_SEED, ID as PROGRAM_ID};

const LAMPORTS_PER_SOL: u64 = 1_000_000_000;
const NOT_IMPLEMENTED: u32 = 6000;
const TOKEN_PROGRAM: Pubkey = anchor_spl::token::ID;
const ATA_PROGRAM: Pubkey = anchor_spl::associated_token::ID;
const SYSTEM_PROGRAM: Pubkey = anchor_lang::system_program::ID;

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

struct Env {
    svm: LiteSVM,
    user: Keypair,
    mint: Pubkey,
}

fn setup() -> Env {
    let mut svm = LiteSVM::new();
    let bytes = include_bytes!("../../../target/deploy/solvex.so");
    svm.add_program(PROGRAM_ID, bytes).unwrap();

    let user = Keypair::new();
    svm.airdrop(&user.pubkey(), 10 * LAMPORTS_PER_SOL).unwrap();

    let mint = Pubkey::new_unique();
    let mut data = vec![0u8; anchor_spl::token::spl_token::state::Mint::LEN];
    anchor_spl::token::spl_token::state::Mint {
        mint_authority: COption::Some(user.pubkey()),
        supply: 1_000_000_000,
        decimals: 6,
        is_initialized: true,
        freeze_authority: COption::None,
    }
    .pack_into_slice(&mut data);
    set_raw(&mut svm, mint, TOKEN_PROGRAM, data);

    Env { svm, user, mint }
}

fn set_raw(svm: &mut LiteSVM, address: Pubkey, owner: Pubkey, data: Vec<u8>) {
    let lamports = svm.minimum_balance_for_rent_exemption(data.len());
    svm.set_account(
        address,
        Account {
            lamports,
            data,
            owner,
            executable: false,
            rent_epoch: 0,
        },
    )
    .unwrap();
}

fn ata(owner: &Pubkey, mint: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[owner.as_ref(), TOKEN_PROGRAM.as_ref(), mint.as_ref()],
        &ATA_PROGRAM,
    )
    .0
}

/// Writes an initialized SPL token account at `address`.
fn set_token_account(env: &mut Env, address: Pubkey, owner: Pubkey, amount: u64) {
    let mut data = vec![0u8; anchor_spl::token::spl_token::state::Account::LEN];
    anchor_spl::token::spl_token::state::Account {
        mint: env.mint,
        owner,
        amount,
        delegate: COption::None,
        state: anchor_spl::token::spl_token::state::AccountState::Initialized,
        is_native: COption::None,
        delegated_amount: 0,
        close_authority: COption::None,
    }
    .pack_into_slice(&mut data);
    set_raw(&mut env.svm, address, TOKEN_PROGRAM, data);
}

/// Writes the token ATA of `owner` and returns its address.
fn set_ata(env: &mut Env, owner: Pubkey, amount: u64) -> Pubkey {
    let address = ata(&owner, &env.mint);
    set_token_account(env, address, owner, amount);
    address
}

/// Writes an Anchor program account (discriminator + Borsh) owned by Solvex.
fn set_program_account<T: AccountSerialize + Space>(env: &mut Env, address: Pubkey, value: &T) {
    let mut data = Vec::with_capacity(8 + T::INIT_SPACE);
    value.try_serialize(&mut data).unwrap();
    data.resize(8 + T::INIT_SPACE, 0);
    set_raw(&mut env.svm, address, PROGRAM_ID, data);
}

fn boveda_pda(creador: &Pubkey, id: u64) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[BOVEDA_SEED, creador.as_ref(), &id.to_le_bytes()], &PROGRAM_ID)
}

fn politica_pda(boveda: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[solvex::POLITICA_SEED, boveda.as_ref()], &PROGRAM_ID)
}

fn regla_pda(owner: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[solvex::REPARTO_SEED, owner.as_ref()], &PROGRAM_ID)
}

fn acuerdo_pda(pagador: &Pubkey, id: u64) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[solvex::ACUERDO_SEED, pagador.as_ref(), &id.to_le_bytes()],
        &PROGRAM_ID,
    )
}

/// Stores a `Boveda` (with `creador` as its only member) and its USDC ATA.
fn set_boveda(env: &mut Env, creador: Pubkey, destinatario: Pubkey) -> Pubkey {
    let id = 1;
    let (address, bump) = boveda_pda(&creador, id);
    let boveda = Boveda {
        creador,
        id,
        tipo: TipoBoveda::SolarSplit,
        estado: EstadoBoveda::Activa,
        nombre: "Depto 3B".to_string(),
        mint: env.mint,
        destinatario,
        monto_meta: 300_000_000,
        vencimiento: 0,
        dias_gracia: 3,
        periodo: 0,
        modo_excedente: ModoExcedente::Reintegrar,
        total_aportado: 0,
        miembros: vec![Miembro {
            wallet: creador,
            cuota: 100_000_000,
            aportado: 0,
            deuda: 0,
            saldo_favor: 0,
            aprobo_destinatario: false,
            reintegrado: false,
        }],
        destinatario_propuesto: None,
        bump,
    };
    set_program_account(env, address, &boveda);
    set_ata(env, address, 0);
    address
}

fn set_politica(env: &mut Env, boveda: Pubkey, agente: Pubkey) -> Pubkey {
    let (address, bump) = politica_pda(&boveda);
    let politica = Politica {
        boveda,
        agente,
        destinos_permitidos: vec![],
        monto_maximo: 1_000_000_000,
        bump,
    };
    set_program_account(env, address, &politica);
    address
}

fn set_regla(env: &mut Env, owner: Pubkey) -> Pubkey {
    let (address, bump) = regla_pda(&owner);
    let regla = ReglaReparto {
        owner,
        mint: env.mint,
        destinos: vec![],
        bump,
    };
    set_program_account(env, address, &regla);
    address
}

/// Stores an `Acuerdo` and its escrow ATA.
fn set_acuerdo(env: &mut Env, pagador: Pubkey, cobrador: Pubkey, politica: Pubkey) -> Pubkey {
    let id = 1;
    let (address, bump) = acuerdo_pda(&pagador, id);
    let acuerdo = Acuerdo {
        pagador,
        cobrador,
        id,
        mint: env.mint,
        monto: 300_000_000,
        moneda_origen: "EUR".to_string(),
        moneda_destino: "ARS".to_string(),
        politica,
        ruta_id: String::new(),
        destino: None,
        plazo: 0,
        estado: EstadoAcuerdo::Creado,
        bump,
    };
    set_program_account(env, address, &acuerdo);
    set_ata(env, address, 0);
    address
}

fn funded_keypair(env: &mut Env) -> Keypair {
    let kp = Keypair::new();
    env.svm.airdrop(&kp.pubkey(), LAMPORTS_PER_SOL).unwrap();
    kp
}

fn ix(accounts: impl ToAccountMetas, data: impl InstructionData) -> Instruction {
    Instruction {
        program_id: PROGRAM_ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    }
}

/// Sends `ix` signed by the env user plus `extra` signers and asserts error 6000.
fn assert_not_implemented(env: &mut Env, ix: Instruction, extra: &[&Keypair]) {
    let mut signers: Vec<&Keypair> = vec![&env.user];
    signers.extend_from_slice(extra);
    let tx = Transaction::new_signed_with_payer(
        &[ix],
        Some(&env.user.pubkey()),
        &signers,
        env.svm.latest_blockhash(),
    );
    match env.svm.send_transaction(tx) {
        Ok(_) => panic!("instruction succeeded; expected NotImplemented"),
        Err(failed) => {
            let err = format!("{:?}", failed.err);
            assert!(
                err.contains(&format!("Custom({NOT_IMPLEMENTED})")),
                "expected NotImplemented (6000), got {err}\nlogs:\n{}",
                failed.meta.logs.join("\n")
            );
        }
    }
}

// ---------------------------------------------------------------------------
// Boveda
// ---------------------------------------------------------------------------

#[test]
fn crear_boveda_returns_not_implemented() {
    let mut env = setup();
    let creador = env.user.pubkey();
    let args = solvex::CrearBovedaArgs {
        id: 7,
        tipo: TipoBoveda::SolarSplit,
        nombre: "Depto 3B".to_string(),
        destinatario: Pubkey::new_unique(),
        monto_meta: 300_000_000,
        vencimiento: 0,
        dias_gracia: 3,
        periodo: 0,
        modo_excedente: ModoExcedente::Reintegrar,
        miembros: vec![NuevoMiembro { wallet: creador, cuota: 100_000_000 }],
        agente: Pubkey::default(),
        destinos_permitidos: vec![],
        monto_maximo: 0,
    };
    let boveda = boveda_pda(&creador, args.id).0;
    let accounts = accounts::CrearBoveda {
        creador,
        boveda,
        politica: politica_pda(&boveda).0,
        mint: env.mint,
        boveda_ata: ata(&boveda, &env.mint),
        token_program: TOKEN_PROGRAM,
        associated_token_program: ATA_PROGRAM,
        system_program: SYSTEM_PROGRAM,
    };
    let ix = ix(accounts, instruction::CrearBoveda { args });
    assert_not_implemented(&mut env, ix, &[]);
}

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
