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

- S32 (L2, Prompt A). "RED: reemplazá el smoke test por tests reales (camino feliz + cada require! que debe fallar). Mostrame que fallan." / "GREEN: implementá lo mínimo para que pasen." / "REFACTOR con los tests en verde." / "Un commit por instrucción con test + código juntos. No escribas código sin su test previo."
- S33 (L2). "a. crear_boveda" / "b. aportar (aportado, cuotas_cubiertas, deuda, saldo_favor)" / "c. liberar (permissionless, idempotente, exige cuotas_cubiertas == n_miembros; adelantar el reloj en LiteSVM)" / "d. reintegrar_excedente" / "e. cancelar (después de vencimiento + dias_gracia) y reembolsar"
- S34 (L2). "f. proponer_destinatario / aprobar_destinatario (unanimidad)" / "g. ReglaReparto + repartir_cobro (suma 100, destinos en remaining_accounts validados, máximo 4)" / "h. retirar (SolarVault, instantáneo, solo el dueño)"
- S35 (L2). "i. crear_acuerdo / aceptar_acuerdo / ejecutar_ruta (solo registra; destino en Politica; monto máximo) / confirmar_entrega (única que mueve fondos; firma acuerdo.cobrador; reparte en la misma transacción) / reembolsar por plazo" / "j. cerrar_boveda y cerrar_regla"
- S36 (L2, seguridad). "u64 y checked_add / checked_sub / checked_mul con error propio." / "Signer y owner validados en cada cuenta; seeds + bump + has_one." / "Test negativo por cada ataque: no miembro aporta, destinatario desviado sin unanimidad, agente envía fuera de Politica, liberar dos veces, liberar antes de tiempo, reembolso después de confirmar." / "Keypairs fuera del repo."
- S37 (L2, renta). "un test que mida el tamaño real de cada cuenta con minimum_balance; actualizá la tabla de renta del README."
- S38 (L2, contrato). "Si necesitás cambiar el contrato (una cuenta o un argumento): PR chico separado a main que regenere app/generated/, avisá en el PR qué cambió y guardalo en Engram con tema solvex/contract/vN."
- S39 (L2, deploy). "Cuando las instrucciones a–e estén en verde: deploy a devnet, publicá el program id en el README y en Engram (solvex/contract/program-id) para que B y C integren. Al final: deploy final, IDL publicado, verificación con solana-verify, y explicame cada instrucción en 3 líneas para defenderla ante el jurado."

## Design decisions (period accounting, no contract change)

- D1. `due(m) = cuota + deuda - saldo_favor` (saturating at 0). `excess(m) = aportado - due` when positive, `shortfall(m) = due - aportado` when positive. Same formulas as the app (`app/lib/domain/vault.ts`).
- D2. `cuotas_cubiertas` / `n_miembros` are not stored (CONTRACT v1 has no such fields). They are derived: the pool covers all `n` quotas when `total_aportado >= sum(due)`, i.e. shortfalls are covered by others' excess. `liberar` requires that, plus `now >= vencimiento` (SolarSplit). SolarVault: `now >= vencimiento || total_aportado >= monto_meta`. SolarExchange vaults cannot be released (`InvalidVaultType`).
- D3. `liberar` transfers `monto_meta` to `destinatario` (SolarVault: the whole balance to the owner) and closes the period. For each member, in member order: shortfall becomes the new `deuda`; excess first covers remaining shortfalls (that covered part becomes the member's new `saldo_favor`); the rest is the member's leftover. Old `deuda`/`saldo_favor` are consumed (they were inside `due`).
- D4. One-shot groups (`periodo == 0`) end `Liberada`; each member's leftover is stored in `aportado` (what the vault still holds for them) and returned by `reintegrar_excedente`. Recurring groups (`periodo > 0`) use `SaldoFavor`: leftover is added to `saldo_favor`, tokens stay as `total_aportado` of the next period, `aportado` resets to 0, `vencimiento += periodo`, `estado` stays `Activa` (a second call in the same period fails `ReleaseConditionsNotMet`). `crear_boveda` rejects `Reintegrar` with `periodo > 0` and `SaldoFavor` with `periodo == 0` (`InvalidPeriod`). One-shot `liberar` is idempotent through `estado` (`AlreadyReleased`).
- D5. Split destinations in `ReglaReparto` / `repartir_cobro` are `Boveda` addresses; `remaining_accounts` carry, per destination, the `Boveda` and its ATA. Shares are floored and the remainder goes to the last destination (same as `app/lib/domain/split.ts`). A share sent to a SolarSplit/SolarVault vault is credited to the rule owner's `aportado` when the owner is a member.
- D7. `reembolsar` on a cancelled group refunds `max(0, aportado + saldo_favor - deuda)`, capped by the remaining `total_aportado`; afterwards `aportado = saldo_favor = deuda = 0`, `reintegrado = true`, `total_aportado -= paid`. Without defaulters, refunding every member empties the vault. A defaulter's debt is not backed by tokens and the program cannot force payment (S21), so a creditor's claim on them is paid only while tokens remain (first come, first served). `pool_covered` compares this period's `sum(aportado)` with `sum(due)`: `total_aportado` also holds carried credit, which `due` already discounts.
- D8. `repartir_cobro` / `confirmar_entrega` destinations are vaults only: a plain-wallet destination fails `InvalidRemainingAccounts` in this version. With the payee's `regla` present, `confirmar_entrega` splits the WHOLE escrow with `distribute_split` (signed by the `Acuerdo` PDA) instead of paying `destino`, which is still validated against the route but receives nothing; without `regla` it pays `destino`.
- D6. Program id `EWkGDpqcRYvbDvJJCofHND2UfEdfX5JkyGjvkjgMWR8W` needs A's keypair (not on this machine). Deploy is blocked until it is provided or a new id is approved (that would be a contract change: S38).

## Tasks

| ID | Specs | Route | Status | Evidence |
| --- | --- | --- | --- | --- |
| T1 | S33 a, S36 | delegated (context backstop) | done | crear_boveda: 7e926c5; RED 27/27 failed with 6000, GREEN 27 passed |
| T2 | S33 b, S36 | delegated | done | aportar: 6d6dc35; RED 7/7 failed, GREEN 7 passed |
| T3 | S33 c, S36 | delegated | done | liberar: 6659bab; RED 13/14 failed with 6000 (wrong-recipient passes via has_one), GREEN 14 passed. Fix B1 (394e04f): `pool_covered` uses this period's `sum(aportado)`; RED probe `probe_recurring_carried_credit_double_counted_locks_vault` (liberar 6027, cancelar 6023), GREEN; +InsufficientFunds, wrong-mint tests (16 passed) |
| T4 | S33 d | delegated | done | reintegrar_excedente: 6a17290; RED 7/8 failed, GREEN 8 passed |
| T5 | S33 e, S36 | delegated | done | cancelar + reembolsar: 28fb508; RED 10/10 and 6/6 failed, GREEN 10 + 6 passed. Fix B2 (D7, 92ef833): RED 4/4 new tests + `probe_recurring_cancel_strands_carried_funds` (30 USDC stranded), GREEN 10 reembolsar tests |
| T6 | S39 | inline | done | Deployed `EWkGDpqcR…` from `e13db5a` (`--arch v0`), tx `2xttKDTv…`, authority `Q3hqyc…`; IDL on-chain via Program Metadata `7G8Eo4…`, fetched and equal to `anchor/idl/solvex.json` |
| T7 | S34 f, S36 | delegated | done | proponer/aprobar_destinatario: d229106; RED 13/13 failed with 6000, GREEN 5 + 8 passed |
| T8 | S34 g | delegated | done | crear_regla: 956a4c2 (RED 11/11, GREEN 11). repartir_cobro: see feat(onchain) commit; RED 15/16 failed with 6000 (only-owner passes via has_one), GREEN 16 passed |
| T9 | S34 h | delegated | done | retirar: a9aabe2; RED 7/8 failed (attack passes via seeds), GREEN 8 passed |
| T10 | S35 i, S36 | delegated | done | acuerdo flow: b7877e9; RED 33/37 failed (4 pass via frozen constraints), GREEN 37 passed. confirmar_entrega split via regla (D8): RED 4/6 new tests failed with NotImplemented, GREEN 16 confirmar_entrega tests passed |
| T11 | S35 j | delegated | done | cerrar_boveda + cerrar_regla: aaa53ff; RED 4/6 failed, GREEN 6 passed. Dust-sweep not possible: CerrarBoveda has no creador ATA (contract) |
| T12 | S37, S4 | delegated | done | rent test + README: see test(onchain) commit; 6 accounts measured |
| T13 | S2, S39 | inline | done | IDL on-chain (T6); verifiable build hash `5295c14c…` (LiteSVM 186/186 on that exact binary), devnet upgraded to it (tx `4rrbBwQ3…`), `solana-verify verify-from-repo` at `6a61cff`: hash matches, PDA upload tx `5YDJWEZt…` |

## Log

- L1: Document created by the contract scaffold (`odd/tasks/contract.md`). Next step: plan tasks per instruction, replace each smoke test in `tests/contract_smoke.rs` with behavior tests as bodies land.
- L2 (2026-11-28): Prompt A from the user, to be done "teniendo en cuenta las partes ya completadas del prompt anterior" (Prompt B on feat/app, PRs #4/#5). Key strings quoted as S32–S39. Decisions D1–D6 recorded above; D2 and D4 resolve conflicts with the prompt's `cuotas_cubiertas == n_miembros` wording and DOC03's "others cover the debtor" rule. Route: writers delegated sequentially (one surface, context backstop), parent reviews each diff and commits stay one per instruction.
- L3 (2026-11-28): Correction batch after independent verification. B1 (carried credit counted twice in `pool_covered`) and B2 (carried credit stranded on cancel) fixed test-first; regression probes live in `tests/probes.rs`. Added D7 (refund rule) and D8 (vault-only split destinations; the whole escrow goes through the rule when `regla` is present). The parked `repartir_cobro` draft was reviewed and kept (shares floored, remainder to last, `[Boveda, ATA]` pairs); added a `regla.mint == mint` check in `distribute_split` and dropped the `chunks_exact` iteration (clippy). `lib.rs` changed only by the `'info` lifetime on the `repartir_cobro` and `confirmar_entrega` wrappers (IDL identical). The demo split uses 60% "Depto 3B" / 40% "Notebook" because a wallet destination is unsupported (D8). `contract_smoke.rs` removed: every instruction now has behavior tests.
- L4 (2026-11-28): Parent spot check after the correction batch (`394e04f`, `92ef833`, `5e95d54`): `npm run anchor-test` 186 passed / 0 failed; IDL byte-identical; `lib.rs` diff is the lifetime-only change on `repartir_cobro`/`confirmar_entrega`. Independent verifier blockers B1 (carried credit double-counted) and B2 (carried credit stranded on cancel) fixed; its probes live in `tests/probes.rs`. Open, needs a human decision: dust donated to a vault ATA blocks `cerrar_boveda` (sweep needs a creador ATA account = contract change, S38); non-agent/non-payee attacks fail with Anchor 2001 (`ConstraintHasOne`) instead of `Unauthorized` (frozen `has_one`); D8 wallet destinations unsupported in splits (the app's split form offers "My wallet"). Blocked (D6): T6/T13 need A's program keypair and a funded devnet wallet; `solana-verify` is not installed and its verifiable build needs Docker. Next: deploy when keys are present, publish program id (README + Engram `solvex/contract/program-id`), IDL on-chain, solana-verify.
- L5 (2026-11-28): Program keypair received from MaxiCarrillo (Prompt 0 author; pubkey `EWkGDpqcR…` verified), stored git-ignored with mode 600. Upgrade authority = new wallet `Q3hqyc…` funded with devnet SOL. First deploy over the public RPC failed mid-write ("Max retries exceeded"); buffer `6R8eRZ…` closed and SOL recovered; retry with `--with-compute-unit-price 50000 --max-sign-attempts 60` succeeded. Anchor 1.2's default build is SBPF v3 and Agave 3.1.10 rejects it ("invalid file header"), so the deployed binary is `cargo build-sbf --arch v0`. `anchor idl init` reported "transaction plan failed" but the metadata account holds the full IDL (zlib, equal to the repo IDL). Localnet rehearsal of the app adapter against this program is green (feat/app `5a147a7`..`ae669fa`). Next: Docker + `solana-verify`, then the app's integration test against devnet.
- L6 (2026-11-28): Docker installed; `solana-verify 0.5.2` (image Solana v4.1.0, Rust 1.95, emulated amd64 on arm64). Verifiable build with an absolute mount path and `--arch v0` → `5295c14c…`; LiteSVM suite green on that binary; devnet program upgraded to it; verify-from-repo against GitHub `6a61cff` matches and the verification PDA is uploaded. All Prompt A deliverables done; open items are the conflicts listed in L4.
