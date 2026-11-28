//! Shared LiteSVM harness: real mint, real ATAs with balances, signed sends, clock control.
#![allow(dead_code, clippy::result_large_err)]

use anchor_lang::{AccountDeserialize, AccountSerialize, InstructionData, Space, ToAccountMetas};
use litesvm::{types::FailedTransactionMetadata, LiteSVM};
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
pub use solvex::{accounts, instruction, state::*, BOVEDA_SEED, ID as PROGRAM_ID};

/// Unix timestamp the clock starts at in every test.
pub const T0: i64 = 1_700_000_000;
pub const USDC: u64 = 1_000_000;

pub const LAMPORTS_PER_SOL: u64 = 1_000_000_000;
pub const TOKEN_PROGRAM: Pubkey = anchor_spl::token::ID;
pub const ATA_PROGRAM: Pubkey = anchor_spl::associated_token::ID;
pub const SYSTEM_PROGRAM: Pubkey = anchor_lang::system_program::ID;

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

pub struct Env {
    pub svm: LiteSVM,
    pub user: Keypair,
    pub mint: Pubkey,
}

pub fn setup() -> Env {
    let mut svm = LiteSVM::new();
    let bytes = include_bytes!("../../../../target/deploy/solvex.so");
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

    let mut env = Env { svm, user, mint };
    set_clock(&mut env, T0);
    env
}

pub fn set_raw(svm: &mut LiteSVM, address: Pubkey, owner: Pubkey, data: Vec<u8>) {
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

pub fn ata(owner: &Pubkey, mint: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[owner.as_ref(), TOKEN_PROGRAM.as_ref(), mint.as_ref()],
        &ATA_PROGRAM,
    )
    .0
}

/// Writes an initialized SPL token account at `address`.
pub fn set_token_account(env: &mut Env, address: Pubkey, owner: Pubkey, amount: u64) {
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
pub fn set_ata(env: &mut Env, owner: Pubkey, amount: u64) -> Pubkey {
    let address = ata(&owner, &env.mint);
    set_token_account(env, address, owner, amount);
    address
}

/// Writes an Anchor program account (discriminator + Borsh) owned by Solvex.
pub fn set_program_account<T: AccountSerialize + Space>(env: &mut Env, address: Pubkey, value: &T) {
    let mut data = Vec::with_capacity(8 + T::INIT_SPACE);
    value.try_serialize(&mut data).unwrap();
    data.resize(8 + T::INIT_SPACE, 0);
    set_raw(&mut env.svm, address, PROGRAM_ID, data);
}

pub fn boveda_pda(creador: &Pubkey, id: u64) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[BOVEDA_SEED, creador.as_ref(), &id.to_le_bytes()], &PROGRAM_ID)
}

pub fn politica_pda(boveda: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[solvex::POLITICA_SEED, boveda.as_ref()], &PROGRAM_ID)
}

pub fn regla_pda(owner: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[solvex::REPARTO_SEED, owner.as_ref()], &PROGRAM_ID)
}

pub fn acuerdo_pda(pagador: &Pubkey, id: u64) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[solvex::ACUERDO_SEED, pagador.as_ref(), &id.to_le_bytes()],
        &PROGRAM_ID,
    )
}

/// Stores a `Boveda` (with `creador` as its only member) and its USDC ATA.
pub fn set_boveda(env: &mut Env, creador: Pubkey, destinatario: Pubkey) -> Pubkey {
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

pub fn set_politica(env: &mut Env, boveda: Pubkey, agente: Pubkey) -> Pubkey {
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

pub fn set_regla(env: &mut Env, owner: Pubkey) -> Pubkey {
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
pub fn set_acuerdo(env: &mut Env, pagador: Pubkey, cobrador: Pubkey, politica: Pubkey) -> Pubkey {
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

pub fn funded_keypair(env: &mut Env) -> Keypair {
    let kp = Keypair::new();
    env.svm.airdrop(&kp.pubkey(), LAMPORTS_PER_SOL).unwrap();
    kp
}

pub fn ix(accounts: impl ToAccountMetas, data: impl InstructionData) -> Instruction {
    Instruction {
        program_id: PROGRAM_ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    }
}


/// Sets the clock to `ts` (unix seconds).
pub fn set_clock(env: &mut Env, ts: i64) {
    let mut clock = env.svm.get_sysvar::<anchor_lang::prelude::Clock>();
    clock.unix_timestamp = ts;
    env.svm.set_sysvar(&clock);
}

pub fn now(env: &Env) -> i64 {
    env.svm.get_sysvar::<anchor_lang::prelude::Clock>().unix_timestamp
}

/// Sends `ix` paid by the env user and signed by it plus `extra` signers.
pub fn send(
    env: &mut Env,
    ix: Instruction,
    extra: &[&Keypair],
) -> Result<(), FailedTransactionMetadata> {
    env.svm.expire_blockhash();
    let mut signers: Vec<&Keypair> = vec![&env.user];
    signers.extend_from_slice(extra);
    let tx = Transaction::new_signed_with_payer(
        &[ix],
        Some(&env.user.pubkey()),
        &signers,
        env.svm.latest_blockhash(),
    );
    env.svm.send_transaction(tx).map(|_| ())
}

/// Anchor error code of a failed transaction, if it is a custom program error.
pub fn error_code(failed: &FailedTransactionMetadata) -> Option<u32> {
    let s = format!("{:?}", failed.err);
    let start = s.find("Custom(")? + "Custom(".len();
    let end = s[start..].find(')')? + start;
    s[start..end].parse().ok()
}

/// Asserts the transaction failed with exactly `expected`.
pub fn assert_err(res: Result<(), FailedTransactionMetadata>, expected: solvex::SolvexError) {
    let code = 6000 + expected as u32;
    match res {
        Ok(()) => panic!("expected error {code} ({expected:?}) but the transaction succeeded"),
        Err(f) => assert_eq!(
            error_code(&f),
            Some(code),
            "expected {expected:?} ({code}); err={:?}\nlogs:\n{}",
            f.err,
            f.meta.logs.join("\n")
        ),
    }
}

pub fn token_balance(env: &Env, address: &Pubkey) -> u64 {
    let acc = env.svm.get_account(address).expect("token account missing");
    anchor_spl::token::spl_token::state::Account::unpack(&acc.data).unwrap().amount
}

pub fn read_boveda(env: &Env, address: &Pubkey) -> Boveda {
    let acc = env.svm.get_account(address).expect("boveda missing");
    Boveda::try_deserialize(&mut acc.data.as_slice()).unwrap()
}

pub fn read_politica(env: &Env, address: &Pubkey) -> Politica {
    let acc = env.svm.get_account(address).expect("politica missing");
    Politica::try_deserialize(&mut acc.data.as_slice()).unwrap()
}

/// Overwrites a stored `Boveda`.
pub fn write_boveda(env: &mut Env, address: Pubkey, boveda: &Boveda) {
    set_program_account(env, address, boveda);
}

pub fn member(wallet: Pubkey, cuota: u64) -> Miembro {
    Miembro {
        wallet,
        cuota,
        aportado: 0,
        deuda: 0,
        saldo_favor: 0,
        aprobo_destinatario: false,
        reintegrado: false,
    }
}

/// A funded keypair with its token ATA holding `tokens`.
pub fn funded_member(env: &mut Env, tokens: u64) -> (Keypair, Pubkey) {
    let kp = funded_keypair(env);
    let ata = set_ata(env, kp.pubkey(), tokens);
    (kp, ata)
}

/// Stores an Active SolarSplit vault (id 1) with the given members and returns
/// `(boveda, boveda_ata)`. `vencimiento` is `T0 + 1000`, grace 3 days, one-shot.
pub fn seed_split(
    env: &mut Env,
    creador: Pubkey,
    destinatario: Pubkey,
    members: Vec<Miembro>,
) -> (Pubkey, Pubkey) {
    let id = 1;
    let (address, bump) = boveda_pda(&creador, id);
    let monto_meta = members.iter().map(|m| m.cuota).sum();
    let boveda = Boveda {
        creador,
        id,
        tipo: TipoBoveda::SolarSplit,
        estado: EstadoBoveda::Activa,
        nombre: "Depto 3B".to_string(),
        mint: env.mint,
        destinatario,
        monto_meta,
        vencimiento: T0 + 1000,
        dias_gracia: 3,
        periodo: 0,
        modo_excedente: ModoExcedente::Reintegrar,
        total_aportado: 0,
        miembros: members,
        destinatario_propuesto: None,
        bump,
    };
    set_program_account(env, address, &boveda);
    let vault_ata = set_ata(env, address, 0);
    (address, vault_ata)
}

pub fn aportar_ix(env: &Env, boveda: Pubkey, miembro: &Pubkey, miembro_ata: Pubkey, monto: u64) -> Instruction {
    ix(
        accounts::Aportar {
            miembro: *miembro,
            boveda,
            mint: env.mint,
            boveda_ata: ata(&boveda, &env.mint),
            miembro_ata,
            token_program: TOKEN_PROGRAM,
        },
        instruction::Aportar { monto },
    )
}

pub fn liberar_ix(env: &Env, boveda: Pubkey, destinatario: Pubkey) -> Instruction {
    ix(
        accounts::Liberar {
            ejecutor: env.user.pubkey(),
            boveda,
            mint: env.mint,
            destinatario,
            boveda_ata: ata(&boveda, &env.mint),
            destinatario_ata: ata(&destinatario, &env.mint),
            token_program: TOKEN_PROGRAM,
        },
        instruction::Liberar {},
    )
}

pub fn reintegrar_ix(env: &Env, boveda: Pubkey, miembro: Pubkey) -> Instruction {
    ix(
        accounts::ReintegrarExcedente {
            ejecutor: env.user.pubkey(),
            boveda,
            mint: env.mint,
            miembro,
            boveda_ata: ata(&boveda, &env.mint),
            miembro_ata: ata(&miembro, &env.mint),
            token_program: TOKEN_PROGRAM,
        },
        instruction::ReintegrarExcedente {},
    )
}

pub fn cancelar_ix(boveda: Pubkey, miembro: &Pubkey) -> Instruction {
    ix(accounts::Cancelar { miembro: *miembro, boveda }, instruction::Cancelar {})
}

pub fn reembolsar_ix(env: &Env, boveda: Pubkey, miembro: Pubkey) -> Instruction {
    ix(
        accounts::Reembolsar {
            ejecutor: env.user.pubkey(),
            boveda,
            mint: env.mint,
            miembro,
            boveda_ata: ata(&boveda, &env.mint),
            miembro_ata: ata(&miembro, &env.mint),
            token_program: TOKEN_PROGRAM,
        },
        instruction::Reembolsar {},
    )
}

pub fn proponer_ix(boveda: Pubkey, miembro: &Pubkey, nuevo: Pubkey) -> Instruction {
    ix(
        accounts::ProponerDestinatario { miembro: *miembro, boveda },
        instruction::ProponerDestinatario { nuevo_destinatario: nuevo },
    )
}

pub fn aprobar_ix(boveda: Pubkey, miembro: &Pubkey) -> Instruction {
    ix(
        accounts::AprobarDestinatario { miembro: *miembro, boveda },
        instruction::AprobarDestinatario {},
    )
}

pub fn crear_regla_ix(env: &Env, owner: Pubkey, destinos: Vec<DestinoReparto>) -> Instruction {
    ix(
        accounts::CrearRegla {
            owner,
            regla: regla_pda(&owner).0,
            mint: env.mint,
            system_program: SYSTEM_PROGRAM,
        },
        instruction::CrearRegla { destinos },
    )
}

pub fn read_regla(env: &Env, address: &Pubkey) -> ReglaReparto {
    let acc = env.svm.get_account(address).expect("regla missing");
    ReglaReparto::try_deserialize(&mut acc.data.as_slice()).unwrap()
}

/// Stores `owner`'s `ReglaReparto` with the given destinations.
pub fn seed_regla(env: &mut Env, owner: Pubkey, destinos: Vec<DestinoReparto>) -> Pubkey {
    let (address, bump) = regla_pda(&owner);
    let regla = ReglaReparto { owner, mint: env.mint, destinos, bump };
    set_program_account(env, address, &regla);
    address
}

pub fn repartir_ix(
    env: &Env,
    owner: Pubkey,
    regla: Pubkey,
    owner_ata: Pubkey,
    monto: u64,
    remaining: Vec<anchor_lang::prelude::AccountMeta>,
) -> Instruction {
    let mut i = ix(
        accounts::RepartirCobro {
            owner,
            regla,
            mint: env.mint,
            owner_ata,
            token_program: TOKEN_PROGRAM,
        },
        instruction::RepartirCobro { monto },
    );
    i.accounts.extend(remaining);
    i
}

/// `[Boveda, ATA]` pairs for `repartir_cobro` / `confirmar_entrega`, both writable.
pub fn split_remaining(env: &Env, bovedas: &[Pubkey]) -> Vec<anchor_lang::prelude::AccountMeta> {
    bovedas
        .iter()
        .flat_map(|b| {
            [
                anchor_lang::prelude::AccountMeta::new(*b, false),
                anchor_lang::prelude::AccountMeta::new(ata(b, &env.mint), false),
            ]
        })
        .collect()
}

pub fn retirar_ix(env: &Env, boveda: Pubkey, creador: Pubkey, creador_ata: Pubkey, monto: u64) -> Instruction {
    ix(
        accounts::Retirar {
            creador,
            boveda,
            mint: env.mint,
            boveda_ata: ata(&boveda, &env.mint),
            creador_ata,
            token_program: TOKEN_PROGRAM,
        },
        instruction::Retirar { monto },
    )
}
