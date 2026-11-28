# contract — Solvex scaffold and on-chain contract (no business logic)

Objective: leave the monorepo structure and the frozen on-chain CONTRACT ready so 3 people can work in parallel. Branch: `main` (then `feat/onchain`, `feat/app`, `feat/backend`). Delivery: `single-pr` direct to main (user-requested). Test runners: `cargo test` (LiteSVM), `vitest`.

## Specs

- S1. "Monorepo con `npx create-solana-dapp@latest --template nextjs-anchor` y la estructura de la sección 3.4 de la propuesta: anchor/, app/, agent/, backend/, e2e/, codama.json. Correr `engram init solvex` en la raíz."
- S2. "Programa Anchor con el CONTRATO completo y sin lógica: Todas las cuentas (Boveda con Vec<Miembro> max 10 y campos deuda, saldo_favor, dias_gracia; ReglaReparto; Acuerdo; Politica) con #[derive(InitSpace)]. Todas las instrucciones de DOC08 con sus Accounts structs, seeds, bumps, has_one y signers definitivos. El cuerpo devuelve err!(SolvexError::NotImplemented). errors.rs con todos los errores previstos."
- S3. "Un test de LiteSVM por instrucción que verifique solo que existe y devuelve NotImplemented (smoke test del contrato)."
- S4. "IDL generado y cliente TypeScript con Codama en app/generated/ (y re-exportado para backend/ y agent/)."
- S5. "Mocks para trabajar sin devnet: app/: un adaptador `SolvexClient` con implementación mock en memoria y la implementación real con @solana/kit + cliente Codama (la real puede fallar con NotImplemented hasta que A termine). agent/: catálogo de rutas simulado (SEPA, Pix, SPEI, CVU) en JSON."
- S6. "CI en GitHub Actions con tres jobs independientes: anchor (build + LiteSVM), app (lint + vitest), backend-agent (lint + vitest). Todos en verde."
- S7. "CONTRIBUTING.md con: dueños por carpeta (A: anchor/, B: app/, C: backend/ agent/ e2e/), ramas feat/onchain, feat/app, feat/backend, regla de que solo A cambia el IDL vía PR que regenera Codama, Conventional Commits, PR a main con CI verde."
- S8. "Tres documentos ODD vacíos listos para cada persona: odd/tasks/onchain.md, odd/tasks/app.md, odd/tasks/backend.md, con sus ## Specs copiados textualmente de DOC03/DOC07 para su área."
- S9. "Commit en main, push, y crear las ramas feat/onchain, feat/app y feat/backend desde ese commit."
- S10. "Al terminar: explicá en 10 líneas el contrato (cuentas e instrucciones) para que las 3 personas lo entiendan igual. Guardá en Engram la decisión del contrato con tema solvex/contract/v1."

## Tasks

| ID | Specs | Route | Status | Evidence |
| --- | --- | --- | --- | --- |
| T1 | S1 | inline | done | template copied, program renamed `solvex`; `.engram/config.json` already had `project_name: solvex` |
| T2 | S2 | inline | done | `anchor build --ignore-keys` ok, 0 warnings; IDL: 18 instructions, 4 accounts, 49 errors (`NotImplemented` = 6000), 12 constants |
| T3 | S3 | inline | done | `cargo test`: 19 passed (18 smoke + account sizes) |
| T4 | S4, S5 | inline | done | IDL committed at `anchor/idl/solvex.json`; Codama -> `app/generated/solvex` (deterministic re-run); app vitest 10 passed; backend 2, agent 3 passed |
| T5 | S6, S7, S8 | inline | done | `.github/workflows/ci.yml` (3 jobs); CONTRIBUTING.md; onchain/app/backend ODD docs, 74 quoted specs verified verbatim against DOC03/DOC07/DOC08 |
| T6 | S9, S10 | inline | done | scaffold commit `90a4d0e` pushed; CI run 46178045480: anchor, app, backend-agent all success; branches `feat/onchain`, `feat/app`, `feat/backend` created from the close-out commit on main; Engram `solvex/contract/v1` saved |

## Log

- L1 (2026-11-28, user request verbatim, abridged to the deliverables already quoted in Specs): "Contexto: construimos Solvex para el Hackatón Dev3pack (Solana). Somos 3 personas que, después de este paso, van a trabajar en paralelo sin esperarse. Tu trabajo es dejar la estructura y el CONTRATO listos para que eso sea posible. NO implementes lógica de negocio." Context protocol: Engram project "solvex", topic "solvex/contract/...". If near context limit: stop, write next step here, mem_session_summary, `engram sync --project solvex`, commit and push.
- L3: Toolchain decisions: anchor-lang/anchor-spl bumped 1.1.2 -> 1.2.2 to match the installed Anchor CLI, `solana-v4` feature cohort, litesvm 0.16 -> 0.18.2 (dependency conflict with anchor 1.2.2), rust-toolchain 1.96 -> 1.100.1 (litesvm 0.18 MSRV 1.97.1).
- L4: Contract decisions beyond DOC08: added `crear_regla`; split `reembolsar` into `reembolsar` (vault, per member) and `reembolsar_acuerdo`; `reintegrar_excedente` per member; `crear_boveda` also inits `Politica` + vault ATA; `crear_acuerdo` funds the escrow and binds the payee `Boveda`/`Politica`; `confirmar_entrega` takes `regla` as an optional account; amounts in `u64`, splits in bps (10000). Rust `MiembroArgs` renamed `NuevoMiembro` (Codama generates `<Type>Args`, which collided with `Miembro`'s). Codama renders no PDAs for `Boveda`/`Acuerdo` (seeds read the account's own fields) and no constants: both mirrored by hand in `app/lib/solvex/{pdas,constants}.ts`, constants checked against the IDL by a test.
- L5: Measured sizes: Boveda 883 B, ReglaReparto 213 B, Acuerdo 255 B, Politica 213 B (README rent table updated).
- L2: Program id `EWkGDpqcRYvbDvJJCofHND2UfEdfX5JkyGjvkjgMWR8W`. Keypair lives in `anchor/target/deploy/solvex-keypair.json` (gitignored) with a copy at `~/.config/solvex/solvex-keypair.json` on the scaffolding machine. It must be handed to A out of band; never committed.
