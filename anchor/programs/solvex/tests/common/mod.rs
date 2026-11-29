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

/// Writes a second, unrelated SPL mint (6 decimals) and returns its address.
pub fn set_other_mint(env: &mut Env) -> Pubkey {
    let mint = Pubkey::new_unique();
    let mut data = vec![0u8; anchor_spl::token::spl_token::state::Mint::LEN];
    anchor_spl::token::spl_token::state::Mint {
        mint_authority: COption::Some(env.user.pubkey()),
        supply: 1_000_000_000,
        decimals: 6,
        is_initialized: true,
        freeze_authority: COption::None,
    }
    .pack_into_slice(&mut data);
    set_raw(&mut env.svm, mint, TOKEN_PROGRAM, data);
    mint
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

pub fn write_politica(env: &mut Env, address: Pubkey, politica: &Politica) {
    set_program_account(env, address, politica);
}

pub fn read_acuerdo(env: &Env, address: &Pubkey) -> Acuerdo {
    let acc = env.svm.get_account(address).expect("acuerdo missing");
    Acuerdo::try_deserialize(&mut acc.data.as_slice()).unwrap()
}

pub fn lamports(env: &Env, address: &Pubkey) -> u64 {
    env.svm.get_account(address).map(|a| a.lamports).unwrap_or(0)
}

pub fn crear_acuerdo_ix(
    env: &Env,
    pagador: Pubkey,
    cobrador: Pubkey,
    boveda: Pubkey,
    politica: Pubkey,
    pagador_ata: Pubkey,
    args: solvex::CrearAcuerdoArgs,
) -> Instruction {
    let acuerdo = acuerdo_pda(&pagador, args.id).0;
    ix(
        accounts::CrearAcuerdo {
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
        },
        instruction::CrearAcuerdo { args },
    )
}

pub fn aceptar_acuerdo_ix(cobrador: Pubkey, acuerdo: Pubkey) -> Instruction {
    ix(accounts::AceptarAcuerdo { cobrador, acuerdo }, instruction::AceptarAcuerdo {})
}

pub fn ejecutar_ruta_ix(agente: Pubkey, politica: Pubkey, acuerdo: Pubkey, ruta_id: &str, destino: Pubkey) -> Instruction {
    ix(
        accounts::EjecutarRuta { agente, politica, acuerdo },
        instruction::EjecutarRuta { ruta_id: ruta_id.to_string(), destino },
    )
}

pub fn confirmar_entrega_ix(
    env: &Env,
    cobrador: Pubkey,
    pagador: Pubkey,
    acuerdo: Pubkey,
    destino: Pubkey,
    regla: Option<Pubkey>,
) -> Instruction {
    ix(
        accounts::ConfirmarEntrega {
            cobrador,
            pagador,
            acuerdo,
            mint: env.mint,
            escrow_ata: ata(&acuerdo, &env.mint),
            destino,
            destino_ata: ata(&destino, &env.mint),
            regla,
            token_program: TOKEN_PROGRAM,
        },
        instruction::ConfirmarEntrega {},
    )
}

pub fn reembolsar_acuerdo_ix(env: &Env, pagador: Pubkey, acuerdo: Pubkey) -> Instruction {
    ix(
        accounts::ReembolsarAcuerdo {
            ejecutor: env.user.pubkey(),
            pagador,
            acuerdo,
            mint: env.mint,
            escrow_ata: ata(&acuerdo, &env.mint),
            pagador_ata: ata(&pagador, &env.mint),
            token_program: TOKEN_PROGRAM,
        },
        instruction::ReembolsarAcuerdo {},
    )
}

/// SolarExchange scenario: payee vault + policy (agent, allow-list), funded payer.
pub struct Exchange {
    pub env: Env,
    pub payer: Keypair,
    pub payer_ata: Pubkey,
    pub payee: Keypair,
    pub agent: Keypair,
    pub boveda: Pubkey,
    pub politica: Pubkey,
    /// A provider deposit address that is in the allow-list besides the payee.
    pub provider: Pubkey,
    pub acuerdo: Pubkey,
}

pub const ACUERDO_ID: u64 = 7;
pub const AGREEMENT_AMOUNT: u64 = 300 * USDC;
pub const PLAZO: i64 = T0 + 10_000;

pub fn exchange() -> Exchange {
    let mut env = setup();
    let payer = funded_keypair(&mut env);
    let payer_ata = set_ata(&mut env, payer.pubkey(), 1_000 * USDC);
    let payee = funded_keypair(&mut env);
    let agent = funded_keypair(&mut env);
    let provider = Pubkey::new_unique();
    let boveda = set_boveda(&mut env, payee.pubkey(), payee.pubkey());
    let mut b = read_boveda(&env, &boveda);
    b.tipo = TipoBoveda::SolarExchange;
    write_boveda(&mut env, boveda, &b);
    let politica = set_politica(&mut env, boveda, agent.pubkey());
    let mut p = read_politica(&env, &politica);
    p.destinos_permitidos = vec![payee.pubkey(), provider];
    p.monto_maximo = 500 * USDC;
    write_politica(&mut env, politica, &p);
    let acuerdo = acuerdo_pda(&payer.pubkey(), ACUERDO_ID).0;
    Exchange { env, payer, payer_ata, payee, agent, boveda, politica, provider, acuerdo }
}

pub fn acuerdo_args() -> solvex::CrearAcuerdoArgs {
    solvex::CrearAcuerdoArgs {
        id: ACUERDO_ID,
        monto: AGREEMENT_AMOUNT,
        moneda_origen: "EUR".to_string(),
        moneda_destino: "ARS".to_string(),
        plazo: PLAZO,
    }
}

impl Exchange {
    pub fn crear(&mut self, args: solvex::CrearAcuerdoArgs) -> Result<(), FailedTransactionMetadata> {
        let ix = crear_acuerdo_ix(
            &self.env,
            self.payer.pubkey(),
            self.payee.pubkey(),
            self.boveda,
            self.politica,
            self.payer_ata,
            args,
        );
        send(&mut self.env, ix, &[&self.payer])
    }

    pub fn aceptar(&mut self) -> Result<(), FailedTransactionMetadata> {
        let ix = aceptar_acuerdo_ix(self.payee.pubkey(), self.acuerdo);
        send(&mut self.env, ix, &[&self.payee])
    }

    pub fn ruta(&mut self, ruta_id: &str, destino: Pubkey) -> Result<(), FailedTransactionMetadata> {
        let ix = ejecutar_ruta_ix(self.agent.pubkey(), self.politica, self.acuerdo, ruta_id, destino);
        send(&mut self.env, ix, &[&self.agent])
    }

    pub fn confirmar(&mut self, destino: Pubkey) -> Result<(), FailedTransactionMetadata> {
        let ix = confirmar_entrega_ix(&self.env, self.payee.pubkey(), self.payer.pubkey(), self.acuerdo, destino, None);
        send(&mut self.env, ix, &[&self.payee])
    }

    pub fn reembolsar(&mut self) -> Result<(), FailedTransactionMetadata> {
        let ix = reembolsar_acuerdo_ix(&self.env, self.payer.pubkey(), self.acuerdo);
        send(&mut self.env, ix, &[])
    }

    /// created -> accepted -> route registered (to `destino`).
    pub fn until_route(&mut self, destino: Pubkey) {
        self.crear(acuerdo_args()).unwrap();
        self.aceptar().unwrap();
        self.ruta("sepa-eurc-usdc", destino).unwrap();
    }
}

pub fn cerrar_boveda_ix(env: &Env, creador: Pubkey, boveda: Pubkey, politica: Pubkey) -> Instruction {
    ix(
        accounts::CerrarBoveda {
            creador,
            boveda,
            politica,
            mint: env.mint,
            boveda_ata: ata(&boveda, &env.mint),
            token_program: TOKEN_PROGRAM,
        },
        instruction::CerrarBoveda {},
    )
}

pub fn cerrar_regla_ix(owner: Pubkey, regla: Pubkey) -> Instruction {
    ix(accounts::CerrarRegla { owner, regla }, instruction::CerrarRegla {})
}
