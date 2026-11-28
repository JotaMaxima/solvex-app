# onchain — Solvex Anchor program (owner A)

Objective: implement every instruction body of CONTRACT v1 and deploy to devnet. Branch: `feat/onchain`. Delivery: PRs to `main` with CI green. Test runner: `cargo test` (LiteSVM) from `anchor/`.

Contract already frozen in `anchor/programs/solvex/` (accounts, seeds, signers, `has_one`, errors). Bodies return `SolvexError::NotImplemented`. Deviations from DOC08 decided while scaffolding: `crear_regla` added (DOC08 has no instruction that creates `ReglaReparto`); `reembolsar` split into `reembolsar` (group vault, one member per call) and `reembolsar_acuerdo` (agreement); `reintegrar_excedente` is one member per call; `crear_boveda` also creates `Politica` and the vault ATA.

## Specs

Copied verbatim from DOC03-1 (Propuesta) and DOC07-1 (Alcance y Demo).

- S1 (DOC07, entregables). "Programa en Rust + Anchor desplegado en devnet."
- S2 (DOC07, entregables). "IDL publicado: generado por Anchor, cliente TypeScript con Codama y programa verificado con `solana-verify` para inspeccionarlo en el explorador."
- S3 (DOC07, entregables). "Repositorio público en GitHub con CI en verde: GitHub Actions corre `anchor build` y los tests de LiteSVM en cada push y pull request."
- S4 (DOC07, entregables). "README con el modelo de datos (cuentas y PDAs) y la tabla de renta."
- S5 (DOC07, prioridades). "**Prioridad 1:** programa de bóvedas con **SolarSplit, SolarVault y SolarExchange** funcionando de punta a punta en devnet, con tests en LiteSVM."
- S6 (DOC07, prioridades). "**Prioridad 2:** `repartir_cobro`, para que un cobro alimente las otras bóvedas."
- S7 (DOC03 §3.2, instrucciones). "`crear_boveda` | Usuario | Tipo, miembros (máximo 10), cuotas, fecha y destinatario válidos"
- S8. "`aportar` | Miembro | Que sea miembro y que el monto sea mayor que 0"
- S9. "`repartir_cobro` | **Dueño de la regla** (`regla.owner`) | Porcentajes de la regla que suman 100% y cada destino coincide con la regla"
- S10. "`liberar` | **Cualquiera** (cron en Railway o botón de la UI) | Que se cumpla la regla: fecha alcanzada y pozo completo, o meta alcanzada. **Idempotente:** cambia el estado a `Liberada` y rechaza un segundo llamado"
- S11. "`reintegrar_excedente` | Cualquiera, después de `liberar` | Devuelve a cada miembro lo que puso de más"
- S12. "`cancelar` | **Cualquier miembro** (SolarSplit) | Que haya pasado `vencimiento + dias_gracia` y el pozo siga incompleto. Cambia el estado a `Cancelada`"
- S13. "`reembolsar` | Miembros / cualquiera | Grupo cancelado o acuerdo vencido sin `confirmar_entrega`: cada uno recupera lo suyo"
- S14. "`cerrar_boveda` | Creador | Saldo de la cuenta de USDC en 0. Cierra la cuenta de USDC, `Politica` y `Boveda` y devuelve la renta al creador"
- S15. "`cerrar_regla` | Dueño de la regla (`regla.owner`) | Que sea el dueño. Cierra `ReglaReparto` y le devuelve la renta"
- S16. "`retirar` | Dueño (SolarVault) | Que sea el dueño. Retiro instantáneo"
- S17. "`crear_acuerdo` / `aceptar_acuerdo` | Pagador y cobrador | Que ambas partes firmen"
- S18. "`ejecutar_ruta` | **Solo el agente** | Destino en la lista permitida (`Politica`) y monto dentro del límite. **Solo registra la ruta en el `Acuerdo`; no mueve fondos**"
- S19. "`confirmar_entrega` | **Quien cobra** (`acuerdo.cobrador`) | `require!(signer == acuerdo.cobrador)` más comparación de `Clock` para el plazo. **Única instrucción que mueve la plata del escrow**: la envía al destino registrado por `ejecutar_ruta` y, si existe `ReglaReparto` de quien cobra, reparte en la misma transacción. Cierra el acuerdo. Si vence el plazo sin esta firma, `reembolsar` devuelve la plata, que sigue entera en el escrow, a quien pagó"
- S20. "`proponer_destinatario` / `aprobar_destinatario` | Miembros | El cambio solo aplica con la aprobación de todos"
- S21 (DOC03 §2.1). "**Si alguien no pagó y otros cubrieron:** el programa registra la deuda en el campo `deuda` del miembro y suma ese monto a su cuota del período siguiente. Lo que pusieron de más quienes cubrieron queda como `saldo_favor` y se descuenta de su próxima cuota. El programa no puede obligar a nadie a pagar: **la deuda queda registrada on-chain, a la vista de todos, y se cobra en la próxima cuota.**"
- S22 (DOC03 §2.1). "**Días de gracia:** al crear el grupo se define `dias_gracia` (por ejemplo, 3). Durante la gracia, `liberar` sigue funcionando apenas el pozo se completa."
- S23 (DOC03 §2.1). "**Caso especial, quien pagó de más:** el programa guarda cuánto aportó cada miembro dentro de la cuenta del grupo. Después del pago, el excedente **se reintegra a quien lo puso** o queda **como saldo a favor** para el período siguiente (se elige al crear el grupo)."
- S24 (DOC03 §2.1). "**Recurrencia:** el grupo decide si es recurrente y define un período de tiempo."
- S25 (DOC03 §3.2, reglas de diseño). "Montos siempre en enteros (`u64`, unidades mínimas de USDC). Nunca `f64` para dinero."
- S26. "Errores con `#[error_code]` y validaciones con `require!`."
- S27. "`liberar` es **idempotente**: cambia el estado a `Liberada` y rechaza un segundo llamado. No importa si el cron y un usuario lo disparan al mismo tiempo."
- S28. "En SolarExchange, `confirmar_entrega` la firma quien cobra, no el backend ni un proveedor. Así es literalmente cierto que \"la empresa no controla el escrow\"."
- S29 (DOC08). "Las bóvedas de destino de `repartir_cobro` entran como `remaining_accounts`. Se valida con `require!` que cada destino coincida con la regla."
- S30 (DOC03 §3.2). "Las keypairs nunca se suben al repositorio."
- S31 (DOC03 §3.2, renta). "Los tamaños exactos se miden en un test de LiteSVM y se actualizan en el README."

## Tasks

| ID | Specs | Route | Status | Evidence |
| --- | --- | --- | --- | --- |

## Log

- L1: Document created by the contract scaffold (`odd/tasks/contract.md`). Next step: plan tasks per instruction, replace each smoke test in `tests/contract_smoke.rs` with behavior tests as bodies land.
