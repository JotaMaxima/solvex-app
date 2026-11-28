use anchor_lang::prelude::*;

/// PDA seed for `Boveda`: `["boveda", creador, id.to_le_bytes()]`.
#[constant]
pub const BOVEDA_SEED: &[u8] = b"boveda";

/// PDA seed for `ReglaReparto`: `["reparto", owner]`.
#[constant]
pub const REPARTO_SEED: &[u8] = b"reparto";

/// PDA seed for `Acuerdo`: `["acuerdo", pagador, id.to_le_bytes()]`.
#[constant]
pub const ACUERDO_SEED: &[u8] = b"acuerdo";

/// PDA seed for `Politica`: `["politica", boveda]`.
#[constant]
pub const POLITICA_SEED: &[u8] = b"politica";

/// Fixed member cap so the `Boveda` size (and its rent) is known in advance.
#[constant]
pub const MAX_MIEMBROS: u8 = 10;

/// Maximum number of destinations in a `ReglaReparto`.
#[constant]
pub const MAX_DESTINOS_REPARTO: u8 = 4;

/// Maximum number of allowed destinations in a `Politica`.
#[constant]
pub const MAX_DESTINOS_PERMITIDOS: u8 = 4;

/// Split percentages are expressed in basis points; they must add up to this value.
#[constant]
pub const BPS_TOTAL: u16 = 10_000;

/// Maximum byte length of `Boveda.nombre`.
#[constant]
pub const MAX_NOMBRE_LEN: u8 = 32;

/// Maximum byte length of a currency code (`Acuerdo.moneda_origen` / `moneda_destino`).
#[constant]
pub const MAX_MONEDA_LEN: u8 = 8;

/// Maximum byte length of `Acuerdo.ruta_id`.
#[constant]
pub const MAX_RUTA_ID_LEN: u8 = 32;

/// Seconds in one day, used to turn `dias_gracia` into a timestamp offset.
#[constant]
pub const SEGUNDOS_POR_DIA: i64 = 86_400;
