// Every instruction module exposes a `handler`; lib.rs always calls it fully qualified.
#![allow(ambiguous_glob_reexports)]

pub mod aceptar_acuerdo;
pub mod aportar;
pub mod aprobar_destinatario;
pub mod cancelar;
pub mod cerrar_boveda;
pub mod cerrar_regla;
pub mod confirmar_entrega;
pub mod crear_acuerdo;
pub mod crear_boveda;
pub mod crear_regla;
pub mod ejecutar_ruta;
pub mod liberar;
pub mod proponer_destinatario;
pub mod reembolsar;
pub mod reembolsar_acuerdo;
pub mod reintegrar_excedente;
pub mod repartir_cobro;
pub mod retirar;

pub use aceptar_acuerdo::*;
pub use aportar::*;
pub use aprobar_destinatario::*;
pub use cancelar::*;
pub use cerrar_boveda::*;
pub use cerrar_regla::*;
pub use confirmar_entrega::*;
pub use crear_acuerdo::*;
pub use crear_boveda::*;
pub use crear_regla::*;
pub use ejecutar_ruta::*;
pub use liberar::*;
pub use proponer_destinatario::*;
pub use reembolsar::*;
pub use reembolsar_acuerdo::*;
pub use reintegrar_excedente::*;
pub use repartir_cobro::*;
pub use retirar::*;
