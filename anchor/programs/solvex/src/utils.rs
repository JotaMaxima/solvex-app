use anchor_lang::prelude::*;
use anchor_spl::associated_token::get_associated_token_address_with_program_id;
use anchor_spl::token_interface::{
    close_account, transfer_checked, CloseAccount, Mint, TokenAccount, TokenInterface, TransferChecked,
};

use crate::{
    constants::{ACUERDO_SEED, BOVEDA_SEED, BPS_TOTAL},
    errors::SolvexError,
    state::{Acuerdo, Boveda, DestinoReparto, EstadoBoveda, ReglaReparto, TipoBoveda},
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

/// Share of `monto` for each destination (D5): `floor(monto * bps / 10_000)`, with the
/// remainder going to the LAST destination so the shares always add up to `monto`.
/// The only split computation in the program: `repartir_cobro` and `confirmar_entrega`
/// both go through `distribute_split`.
pub fn split_shares(monto: u64, destinos: &[DestinoReparto]) -> Result<Vec<u64>> {
    require!(!destinos.is_empty(), SolvexError::NoSplitDestinations);
    let mut shares = Vec::with_capacity(destinos.len());
    let mut assigned: u64 = 0;
    for d in &destinos[..destinos.len() - 1] {
        let share = (monto as u128)
            .checked_mul(d.bps as u128)
            .ok_or(SolvexError::MathOverflow)?
            / BPS_TOTAL as u128;
        let share = u64::try_from(share).map_err(|_| SolvexError::MathOverflow)?;
        assigned = assigned.checked_add(share).ok_or(SolvexError::MathOverflow)?;
        shares.push(share);
    }
    shares.push(monto.checked_sub(assigned).ok_or(SolvexError::MathOverflow)?);
    Ok(shares)
}

/// Splits `monto` from `from` across `regla.destinos`.
///
/// `remaining` carries, per destination in rule order, `[Boveda, its ATA]` (both writable).
/// Per destination it checks that the `Boveda` is the one in the rule
/// (`SplitDestinationMismatch`), is owned by this program and the pair is shaped as
/// expected (`InvalidRemainingAccounts`), that its ATA is the ATA of `(boveda, mint)`
/// (`SplitDestinationMismatch`), and that the vault holds the same mint, is `Activa`, is not
/// a SolarExchange vault and has `owner` as a member (it would strand funds otherwise).
/// The owner's `aportado` and the vault's `total_aportado` are credited with the share.
/// `signer_seeds` is empty when `authority` signed the transaction itself.
#[allow(clippy::too_many_arguments)]
pub fn distribute_split<'info>(
    regla: &ReglaReparto,
    owner: &Pubkey,
    remaining: &[AccountInfo<'info>],
    monto: u64,
    from: &AccountInfo<'info>,
    authority: &AccountInfo<'info>,
    signer_seeds: &[&[&[u8]]],
    mint: &InterfaceAccount<'info, Mint>,
    token_program: &Interface<'info, TokenInterface>,
) -> Result<()> {
    require_keys_eq!(regla.mint, mint.key(), SolvexError::InvalidMint);
    require!(
        remaining.len() == regla.destinos.len().checked_mul(2).ok_or(SolvexError::MathOverflow)?,
        SolvexError::InvalidRemainingAccounts
    );
    let shares = split_shares(monto, &regla.destinos)?;

    for (i, (destino, share)) in regla.destinos.iter().zip(shares).enumerate() {
        let (boveda_info, ata_info) = (&remaining[2 * i], &remaining[2 * i + 1]);
        require_keys_eq!(boveda_info.key(), destino.destino, SolvexError::SplitDestinationMismatch);
        let expected_ata = get_associated_token_address_with_program_id(
            &destino.destino,
            &mint.key(),
            &token_program.key(),
        );
        require_keys_eq!(ata_info.key(), expected_ata, SolvexError::SplitDestinationMismatch);
        require!(
            boveda_info.owner == &crate::ID && boveda_info.is_writable,
            SolvexError::InvalidRemainingAccounts
        );
        require!(
            ata_info.owner == &token_program.key() && ata_info.is_writable,
            SolvexError::InvalidRemainingAccounts
        );

        {
            let mut data = boveda_info.try_borrow_mut_data()?;
            let mut boveda = Boveda::try_deserialize(&mut &data[..])
                .map_err(|_| error!(SolvexError::InvalidRemainingAccounts))?;
            require_keys_eq!(boveda.mint, mint.key(), SolvexError::InvalidMint);
            require!(boveda.estado == EstadoBoveda::Activa, SolvexError::VaultNotActive);
            require!(boveda.tipo != TipoBoveda::SolarExchange, SolvexError::InvalidVaultType);
            let idx = boveda.member_index(owner).ok_or(SolvexError::NotAMember)?;
            let member = &mut boveda.miembros[idx];
            member.aportado = member.aportado.checked_add(share).ok_or(SolvexError::MathOverflow)?;
            boveda.total_aportado = boveda
                .total_aportado
                .checked_add(share)
                .ok_or(SolvexError::MathOverflow)?;
            boveda.try_serialize(&mut &mut data[..])?;
        }

        if share > 0 {
            transfer_checked(
                CpiContext::new_with_signer(
                    token_program.key(),
                    TransferChecked {
                        from: from.clone(),
                        mint: mint.to_account_info(),
                        to: ata_info.clone(),
                        authority: authority.clone(),
                    },
                    signer_seeds,
                ),
                share,
                mint.decimals,
            )?;
        }
    }
    Ok(())
}
