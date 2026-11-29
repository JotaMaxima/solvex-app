//! S31/S37: measures the real on-chain size of every account the program creates, and its
//! rent-exempt minimum. The README rent table is copied from this output
//! (`cargo test --test rent -- --nocapture`).

#![allow(clippy::result_large_err)]

mod common;

use common::*;
use solana_sdk::{pubkey::Pubkey, signer::Signer};
use solvex::CrearBovedaArgs;

struct Row {
    name: &'static str,
    size: usize,
    lamports: u64,
    rent: u64,
}

fn row(env: &Env, name: &'static str, address: &Pubkey) -> Row {
    let acc = env.svm.get_account(address).unwrap_or_else(|| panic!("{name} was not created"));
    Row {
        name,
        size: acc.data.len(),
        lamports: acc.lamports,
        rent: env.svm.minimum_balance_for_rent_exemption(acc.data.len()),
    }
}

#[test]
fn measures_every_account_size_and_rent() {
    let mut env = setup();
    let creador = env.user.pubkey();

    // Boveda with 10 members + Politica with 4 destinations + vault ATA, in one instruction.
    let args = CrearBovedaArgs {
        id: 1,
        tipo: TipoBoveda::SolarSplit,
        nombre: "N".repeat(32),
        destinatario: Pubkey::new_unique(),
        monto_meta: 10 * 100 * USDC,
        vencimiento: T0 + 1000,
        dias_gracia: 3,
        periodo: 0,
        modo_excedente: ModoExcedente::Reintegrar,
        miembros: (0..10)
            .map(|i| NuevoMiembro {
                wallet: if i == 0 { creador } else { Pubkey::new_unique() },
                cuota: 100 * USDC,
            })
            .collect(),
        agente: Pubkey::new_unique(),
        destinos_permitidos: (0..4).map(|_| Pubkey::new_unique()).collect(),
        monto_maximo: 1_000 * USDC,
    };
    let boveda = boveda_pda(&creador, 1).0;
    let ix1 = ix(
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
    send(&mut env, ix1, &[]).unwrap();

    // ReglaReparto with 4 destinations.
    let destinos = (0..4).map(|_| DestinoReparto { destino: Pubkey::new_unique(), bps: 2_500 }).collect();
    let ix2 = crear_regla_ix(&env, creador, destinos);
    send(&mut env, ix2, &[]).unwrap();

    // Acuerdo + escrow ATA.
    let mut x = exchange();
    x.crear(acuerdo_args()).unwrap();

    let rows = [
        row(&env, "Boveda (10 members)", &boveda),
        row(&env, "Vault USDC ATA", &ata(&boveda, &env.mint)),
        row(&env, "Politica (4 destinations)", &politica_pda(&boveda).0),
        row(&env, "ReglaReparto (4 destinations)", &regla_pda(&creador).0),
        row(&x.env, "Acuerdo", &x.acuerdo),
        row(&x.env, "Escrow USDC ATA", &ata(&x.acuerdo, &x.env.mint)),
    ];

    println!("| Account | Size | Rent (lamports) | SOL |");
    for r in &rows {
        println!("| {} | {} B | {} | {:.4} |", r.name, r.size, r.rent, r.rent as f64 / LAMPORTS_PER_SOL as f64);
        assert_eq!(r.lamports, r.rent, "{} must hold exactly the rent-exempt minimum", r.name);
        assert!(r.size <= 10_240, "{} exceeds the max size of a single CPI allocation", r.name);
    }

    // Sizes are fixed by the contract (8-byte discriminator + INIT_SPACE).
    use anchor_lang::Space;
    assert_eq!(rows[0].size, 8 + Boveda::INIT_SPACE);
    assert_eq!(rows[2].size, 8 + Politica::INIT_SPACE);
    assert_eq!(rows[3].size, 8 + ReglaReparto::INIT_SPACE);
    assert_eq!(rows[4].size, 8 + Acuerdo::INIT_SPACE);
    assert_eq!(rows[1].size, 165);
    assert_eq!(rows[5].size, 165);
}
