use anchor_lang::prelude::*;
use anchor_spl::token_interface::{
    close_account, transfer_checked, CloseAccount, Mint, TokenAccount, TokenInterface, TransferChecked,
};

use crate::{
    constants::{ACUERDO_SEED, BOVEDA_SEED},
    state::{Acuerdo, Boveda},
};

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

/// Moves `amount` out of the escrow ATA, signed with the `Acuerdo` PDA seeds.
pub fn transfer_from_escrow<'info>(
    acuerdo: &Account<'info, Acuerdo>,
    from: &InterfaceAccount<'info, TokenAccount>,
    to: &InterfaceAccount<'info, TokenAccount>,
    mint: &InterfaceAccount<'info, Mint>,
    token_program: &Interface<'info, TokenInterface>,
    amount: u64,
) -> Result<()> {
    let id = acuerdo.id.to_le_bytes();
    let bump = [acuerdo.bump];
    let seeds: &[&[u8]] = &[ACUERDO_SEED, acuerdo.pagador.as_ref(), &id, &bump];
    transfer_checked(
        CpiContext::new_with_signer(
            token_program.key(),
            TransferChecked {
                from: from.to_account_info(),
                mint: mint.to_account_info(),
                to: to.to_account_info(),
                authority: acuerdo.to_account_info(),
            },
            &[seeds],
        ),
        amount,
        mint.decimals,
    )
}

/// Closes the (empty) escrow ATA, signed with the `Acuerdo` PDA seeds; rent goes to `destination`.
pub fn close_escrow<'info>(
    acuerdo: &Account<'info, Acuerdo>,
    escrow: &InterfaceAccount<'info, TokenAccount>,
    destination: &AccountInfo<'info>,
    token_program: &Interface<'info, TokenInterface>,
) -> Result<()> {
    let id = acuerdo.id.to_le_bytes();
    let bump = [acuerdo.bump];
    let seeds: &[&[u8]] = &[ACUERDO_SEED, acuerdo.pagador.as_ref(), &id, &bump];
    close_account(CpiContext::new_with_signer(
        token_program.key(),
        CloseAccount {
            account: escrow.to_account_info(),
            destination: destination.clone(),
            authority: acuerdo.to_account_info(),
        },
        &[seeds],
    ))
}
