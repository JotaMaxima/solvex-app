use anchor_lang::prelude::*;
use anchor_spl::token_interface::{transfer_checked, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::{constants::BOVEDA_SEED, state::Boveda};

/// Moves `amount` out of the vault ATA, signed with the `Boveda` PDA seeds.
pub fn transfer_from_vault<'info>(
    boveda: &Account<'info, Boveda>,
    from: &InterfaceAccount<'info, TokenAccount>,
    to: &InterfaceAccount<'info, TokenAccount>,
    mint: &InterfaceAccount<'info, Mint>,
    token_program: &Interface<'info, TokenInterface>,
    amount: u64,
) -> Result<()> {
    let id = boveda.id.to_le_bytes();
    let bump = [boveda.bump];
    let seeds: &[&[u8]] = &[BOVEDA_SEED, boveda.creador.as_ref(), &id, &bump];
    transfer_checked(
        CpiContext::new_with_signer(
            token_program.key(),
            TransferChecked {
                from: from.to_account_info(),
                mint: mint.to_account_info(),
                to: to.to_account_info(),
                authority: boveda.to_account_info(),
            },
            &[seeds],
        ),
        amount,
        mint.decimals,
    )
}
