use anchor_lang::prelude::*;

/// Which of the three Solvex modules a vault belongs to.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum TipoBoveda {
    /// Personal savings goal. Single member (the creator), instant withdraw.
    SolarVault,
    /// Group pool that pays a fixed recipient at the due date.
    SolarSplit,
    /// Payee profile for cross-border payments; holds the agent `Politica`.
    SolarExchange,
}

/// Lifecycle of a vault. `liberar` and `cancelar` are one-way transitions.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum EstadoBoveda {
    Activa,
    Liberada,
    Cancelada,
}

/// What happens to what a member paid on top of their quota (SolarSplit).
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum ModoExcedente {
    /// `reintegrar_excedente` sends the surplus back to the member.
    Reintegrar,
    /// The surplus stays as `saldo_favor` and is discounted from the next quota.
    SaldoFavor,
}

/// One member of a vault. Members live inside `Boveda`; there is no separate account.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, InitSpace, Debug)]
pub struct Miembro {
    pub wallet: Pubkey,
    /// Quota for the current period, in USDC base units.
    pub cuota: u64,
    /// Accumulated contribution for the current period, in USDC base units.
    pub aportado: u64,
    /// Debt carried to the next period when others covered this member.
    pub deuda: u64,
    /// Credit carried to the next period when this member covered others.
    pub saldo_favor: u64,
    /// Approval of the pending `Boveda.destinatario_propuesto`.
    pub aprobo_destinatario: bool,
    /// Set once the member got their surplus or refund back (idempotency guard).
    pub reintegrado: bool,
}

/// Input for each member in `crear_boveda`.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, Debug)]
pub struct NuevoMiembro {
    pub wallet: Pubkey,
    pub cuota: u64,
}

/// A programmable vault. PDA: `["boveda", creador, id.to_le_bytes()]`.
/// Its USDC lives in the ATA of this PDA; only the program can move it.
#[account]
#[derive(InitSpace)]
pub struct Boveda {
    pub creador: Pubkey,
    pub id: u64,
    pub tipo: TipoBoveda,
    pub estado: EstadoBoveda,
    #[max_len(32)]
    pub nombre: String,
    /// Token mint held by the vault (USDC).
    pub mint: Pubkey,
    /// Who gets paid on `liberar`. For SolarVault it is the creator.
    pub destinatario: Pubkey,
    /// Target amount in USDC base units (pool total or savings goal).
    pub monto_meta: u64,
    /// Due date / goal date as a unix timestamp.
    pub vencimiento: i64,
    pub dias_gracia: u16,
    /// Recurring period in seconds. `0` means the vault is not recurring.
    pub periodo: i64,
    pub modo_excedente: ModoExcedente,
    /// Sum of every member `aportado` for the current period.
    pub total_aportado: u64,
    #[max_len(10)]
    pub miembros: Vec<Miembro>,
    /// Pending recipient change; applies only when every member approves.
    pub destinatario_propuesto: Option<Pubkey>,
    pub bump: u8,
}

impl Miembro {
    /// What the member owes this period: `cuota + deuda - saldo_favor` (floored at 0).
    pub fn due(&self) -> Result<u64> {
        let gross = self
            .cuota
            .checked_add(self.deuda)
            .ok_or(crate::errors::SolvexError::MathOverflow)?;
        Ok(gross.saturating_sub(self.saldo_favor))
    }
}

impl Boveda {
    /// Sum of every member `due` for the current period.
    pub fn sum_due(&self) -> Result<u64> {
        let mut total: u64 = 0;
        for m in &self.miembros {
            total = total
                .checked_add(m.due()?)
                .ok_or(crate::errors::SolvexError::MathOverflow)?;
        }
        Ok(total)
    }

    /// Sum of every member `aportado` in the current period. Unlike `total_aportado`
    /// it excludes tokens carried over from the previous period as `saldo_favor`.
    pub fn sum_aportado(&self) -> Result<u64> {
        let mut total: u64 = 0;
        for m in &self.miembros {
            total = total
                .checked_add(m.aportado)
                .ok_or(crate::errors::SolvexError::MathOverflow)?;
        }
        Ok(total)
    }

    /// The pool covers every quota when this period's contributions reach the sum of dues
    /// (shortfalls are covered by other members' excess). `due` already discounts the
    /// carried `saldo_favor`, so the carried tokens must not be counted again here.
    pub fn pool_covered(&self) -> Result<bool> {
        Ok(self.sum_aportado()? >= self.sum_due()?)
    }

    pub fn member_index(&self, wallet: &Pubkey) -> Option<usize> {
        self.miembros.iter().position(|m| &m.wallet == wallet)
    }

    /// Applies the pending recipient once every member approved it, then clears the
    /// proposal and the approvals. Returns whether the change was applied.
    pub fn apply_recipient_if_unanimous(&mut self) -> bool {
        let Some(nuevo) = self.destinatario_propuesto else {
            return false;
        };
        if !self.miembros.iter().all(|m| m.aprobo_destinatario) {
            return false;
        }
        self.destinatario = nuevo;
        self.destinatario_propuesto = None;
        for m in self.miembros.iter_mut() {
            m.aprobo_destinatario = false;
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn miembro(cuota: u64, aportado: u64, deuda: u64, saldo_favor: u64) -> Miembro {
        Miembro {
            wallet: Pubkey::new_unique(),
            cuota,
            aportado,
            deuda,
            saldo_favor,
            aprobo_destinatario: false,
            reintegrado: false,
        }
    }

    fn boveda(miembros: Vec<Miembro>, total_aportado: u64) -> Boveda {
        Boveda {
            creador: Pubkey::new_unique(),
            id: 1,
            tipo: TipoBoveda::SolarSplit,
            estado: EstadoBoveda::Activa,
            nombre: String::new(),
            mint: Pubkey::new_unique(),
            destinatario: Pubkey::new_unique(),
            monto_meta: 300,
            vencimiento: 0,
            dias_gracia: 0,
            periodo: 30,
            modo_excedente: ModoExcedente::SaldoFavor,
            total_aportado,
            miembros,
            destinatario_propuesto: None,
            bump: 255,
        }
    }

    #[test]
    fn carried_credit_is_not_counted_as_this_periods_contribution() {
        // Period 2: B carries 30 of credit (due 70). A pays 100, B 70, C 70 (30 short):
        // 240 contributed this period against dues of 270; the vault holds 270 (30 carried).
        let b = boveda(
            vec![miembro(100, 100, 0, 0), miembro(100, 70, 0, 30), miembro(100, 70, 0, 0)],
            270,
        );
        assert_eq!(b.sum_due().unwrap(), 270);
        assert_eq!(b.sum_aportado().unwrap(), 240);
        // The old rule (total_aportado >= sum_due) would say covered; it is not.
        assert!(!b.pool_covered().unwrap());
    }

    #[test]
    fn pool_is_covered_when_this_periods_contributions_reach_the_dues() {
        let b = boveda(
            vec![miembro(100, 100, 0, 0), miembro(100, 70, 0, 30), miembro(100, 100, 0, 0)],
            300,
        );
        assert!(b.pool_covered().unwrap());
    }

    #[test]
    fn debt_raises_the_dues_the_pool_must_cover() {
        let b = boveda(vec![miembro(100, 100, 0, 0), miembro(100, 100, 20, 0)], 200);
        assert_eq!(b.sum_due().unwrap(), 220);
        assert!(!b.pool_covered().unwrap());
    }
}
