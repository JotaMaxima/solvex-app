import { address, none, type Address } from "@solana/kit";
import {
  BOVEDA_DISCRIMINATOR,
  EstadoBoveda,
  ModoExcedente,
  TipoBoveda,
  type Boveda,
  type Miembro,
} from "./solvex";

export const DIA = 86_400n;
export const AHORA = 1_800_000_000n;

export const WALLETS = {
  creador: address("9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin"),
  lucia: address("4Nd1mBQtrMJVYVfKf2PJy9NZUZdTAsp7D4xWLs4gDB4T"),
  martin: address("8qbHbw2BbbTHBW1sbeqakYXVKRQM8Ne7pLK7m6CVfeR"),
  sofia: address("6dNA3Fz8Qm4K2hWBDqsUsJJq3uZfJbYzVk5VbXXxw2Mr"),
  propietario: address("2WDq7wSs9zYrpx2kbHDA4RKTRyXQ2YQ3bVpnS1b4pcsJ"),
};

export function miembro(wallet: Address, cuota: bigint, aportado = 0n): Miembro {
  return {
    wallet,
    cuota,
    aportado,
    deuda: 0n,
    saldoFavor: 0n,
    aproboDestinatario: false,
    reintegrado: false,
  };
}

/** SolarSplit "Depto 3B": 3 members x 100 USDC, due at `AHORA`. Override any field. */
export function bovedaFixture(overrides: Partial<Boveda> = {}): Boveda {
  const miembros = overrides.miembros ?? [
    miembro(WALLETS.lucia, 100_000_000n),
    miembro(WALLETS.martin, 100_000_000n),
    miembro(WALLETS.sofia, 100_000_000n),
  ];
  return {
    discriminator: BOVEDA_DISCRIMINATOR,
    creador: WALLETS.creador,
    id: 1n,
    tipo: TipoBoveda.SolarSplit,
    estado: EstadoBoveda.Activa,
    nombre: "Depto 3B",
    mint: address("Gh9ZwEmdLJ8DscKNTkTqPbNwLNNBjuSzaG9Vp2KGtKJr"),
    destinatario: WALLETS.propietario,
    montoMeta: 300_000_000n,
    vencimiento: AHORA,
    diasGracia: 3,
    periodo: 0n,
    modoExcedente: ModoExcedente.Reintegrar,
    totalAportado: miembros.reduce((sum, m) => sum + m.aportado, 0n),
    destinatarioPropuesto: none(),
    bump: 255,
    ...overrides,
    miembros,
  };
}
