use anchor_lang::prelude::*;

/// One destination of a split, in basis points (10000 = 100%).
#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, InitSpace, Debug)]
pub struct DestinoReparto {
    /// Owner of the receiving token account: a `Boveda` PDA or a wallet.
    pub destino: Pubkey,
    pub bps: u16,
}

/// How an incoming payment is split across vaults. PDA: `["reparto", owner]`.
#[account]
#[derive(InitSpace)]
pub struct ReglaReparto {
    pub owner: Pubkey,
    pub mint: Pubkey,
    #[max_len(4)]
    pub destinos: Vec<DestinoReparto>,
    pub bump: u8,
}
