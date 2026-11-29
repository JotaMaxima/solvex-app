# app — Solvex Next.js frontend (owner B)

Objective: build the UI for SolarSplit, SolarVault and SolarExchange on top of the `SolvexClient` port. Branch: `feat/app`. Delivery: PRs to `main` with CI green. Test runner: `vitest` (root config, `app/**/*.test.ts`).

Start against `createMockSolvexClient` (`app/lib/solvex/`); switch to `createKitSolvexClient` per instruction as A ships them. Never edit `app/generated/`.

## Specs

Copied verbatim from DOC03-1 (Propuesta) and DOC07-1 (Alcance y Demo).

- S1 (DOC07, entregables). "Frontend con `@solana/kit` y RPC de Helius."
- S2 (DOC07, entregables). "Video demo de 60 segundos exactos."
- S3 (DOC07, demo). "**0–10 s:** se crea el grupo \"Depto 3B\" (3 miembros, alquiler de 300 USDC, vencimiento configurado 2 minutos en el futuro)."
- S4 (DOC07, demo). "**10–25 s:** Lucía recibe un cobro por SolarExchange (EURC de devnet). Firma `confirmar_entrega` y, en la misma transacción, el cobro se reparte entre el pozo \"Depto 3B\" y su meta \"Notebook\" en SolarVault."
- S5 (DOC07, demo). "**25–40 s:** sus compañeros depositan su cuota en partes; uno paga de más."
- S6 (DOC07, demo). "**40–50 s:** llega el vencimiento: `liberar` paga el alquiler al propietario y `reintegrar_excedente` devuelve lo extra a quien pagó de más."
- S7 (DOC07, demo). "**50–60 s:** cierre de seguridad: se intenta que el agente \"mande todo a otra wallet\" y el programa rechaza la transacción."
- S8 (DOC07, demo). "Cada paso muestra la firma de la transacción en el explorador de bloques. El tramo de espera del vencimiento se corta en la edición, pero las transacciones son reales."
- S9 (DOC03 §3.1). "Frontend | **Next.js + React** | Interfaz web"
- S10 (DOC03 §3.1). "SDK cliente | **`@solana/kit`** | RPC, transacciones y firmas desde TypeScript"
- S11 (DOC03 §3.1). "Cliente tipado | **Codama** | Genera el cliente TypeScript a partir del IDL; nada se arma a mano"
- S12 (DOC03 §3.1). "Wallets | **Wallet Standard** (Phantom, Solflare, Backpack) | Conectar y firmar"
- S13 (DOC03 §3.1). "Pagos por QR | **Solana Pay** | Links y QR de cobro"
- S14 (DOC03 §3.1). "Automatización | **Cron en Railway** (vía principal); botón en la UI como respaldo | Disparar `liberar` al vencimiento"
- S15 (DOC03 §3.1). "Hosting del frontend | **Vercel** | Deploy del frontend en cada push"
- S16 (DOC03 §2.1). "Se crea un grupo (por ejemplo, **\"Depto 3B\"**) con miembros (máximo 10), la cuota de cada uno, el destinatario y la fecha de vencimiento. **Los miembros y cuotas quedan fijos** al crear el grupo."
- S17 (DOC03 §2.1). "Cada miembro deposita su cuota en USDC cuando quiere, incluso en partes."
- S18 (DOC03 §2.1). "**Para cambiar miembros en el MVP:** se cierra el grupo y se crea uno nuevo. En la UI, un botón \"Duplicar grupo\" copia los datos y deja editar."
- S19 (DOC03 §2.2). "El usuario crea una meta: nombre, monto objetivo y fecha (por ejemplo, \"Notebook — USD 900 — marzo\")."
- S20 (DOC03 §2.2). "**Conversión a dólar estable:** si aporta en SOL u otro token, se convierte a USDC en el momento con un exchange descentralizado (Jupiter). Los aportes en pesos requieren un proveedor que convierta moneda local a USDC (en el hackathon se simula)."
- S21 (DOC03 §2.2). "El retiro es **instantáneo**: el diferencial no está en bloquear la salida, sino en cómo entra la plata."
- S22 (DOC03 §2.2). "No es un producto de inversión: **no promete rendimientos** ni se presenta como plan de jubilación. Es ahorro en dólares digitales con reglas."
- S23 (DOC03 §2.3). "El agente arma 2 o 3 rutas y les muestra a los dos lo mismo: cuánto cuesta, cuánto llega y en cuánto tiempo. Ejemplo: euros por SEPA → EURC → USDC en Solana → pesos por transferencia a un CVU."
- S24 (L2, Prompt B). "Tests y lógica: formateo de montos (u64 ↔ USDC), estados de bóveda, cuotas, deuda, saldo a favor, excedentes."
- S25 (L2). "Pantallas: crear grupo SolarSplit, aportar, estado del pozo, botón liberar de respaldo, metas SolarVault con su porcentaje de reparto, regla de reparto, acuerdo SolarExchange (vista de rutas que devuelve el agente; usá el formato del catálogo mock de agent/)."
- S26 (L2). "Cada acción muestra la firma de la transacción con link al explorador de devnet."
- S27 (L2). "Cuando haya program id: tests de integración del adaptador real contra devnet."
- S28 (L2). "Deploy en Vercel desde main."
- S29 (L2). "Exponé atributos data-testid estables en cada paso del demo (crear grupo, aportar, liberar, confirmar_entrega, intento de desvío) porque la Persona C escribe el E2E contra ellos. Documentalos en odd/tasks/app.md y en Engram (solvex/app/testids)."
- S30 (L2). "GSAP + Lenis solo en la landing; Motion en las pantallas de la app. Un mismo elemento nunca lo animan los dos." / "Una sola instancia de Lenis en el layout raíz, manejada por el ticker de GSAP." / "todo respeta prefers-reduced-motion."
- S31 (L2). "Pruebas primero con Vitest (lógica) y Testing Library (componentes)." / "Solo @solana/kit + cliente Codama." / "RPC de Helius por variable de entorno. Wallet Standard (Phantom, Solflare, Backpack)." / "Código, textos de UI y comentarios en inglés." / "Un commit por funcionalidad con sus tests."

## Tasks

| ID | Specs | Route | Status | Evidence |
| --- | --- | --- | --- | --- |
| T1 | S24 | inline | done | RED "Cannot find module" → GREEN; `7ff3a2c` |
| T2 | S31 | inline | done (PR pending push) | Branch `chore/app-testing-library` `c9bee74`: Testing Library + jsdom 26 + `vitest.config.ts` (`*.test.{ts,tsx}`, setup file). Merged into feat/app `9396d15`. Push failed: no GitHub credentials on this machine |
| T3 | S25, S26, S29, S30 | inline | done (mock) | `b813e92` config/tx links/policy guard, `a5cec33` components, `3ea243b` mock split on confirm, `9c70c57` Helius + provider, `62211e0` screens; demo flow integration test green |
| T4 | S30 | delegated (writer, parallel unit: disjoint surface `app/page.tsx`, `app/components/landing/**`) | done | `5b5530f`, copy fix `1590432`; RED "Failed to resolve import ./smooth-scroll" → GREEN 10/10 |
| T5 | S27 | inline | done | Real adapter vs the deployed program: localnet `bash app/test/localnet/run.sh` 3/3 and devnet `bash app/test/devnet/run.sh` 3/3 (Helius, ~0.6 devnet SOL per run) |
| T6 | S28 | — | pending | Vercel project + env vars (human). `next build` passes after `next@16.4.6` (`7acfc4d`, chore branch) |

## Environment

| Variable | Default | Use |
| --- | --- | --- |
| `NEXT_PUBLIC_SOLVEX_ADAPTER` | `mock` | `mock` (in-memory, demo personas) or `kit` (real program via `@solana/kit` + Codama) |
| `NEXT_PUBLIC_HELIUS_RPC_URL` | public devnet | Helius devnet RPC (required for `kit`); WebSocket is derived (`https` → `wss`) |
| `NEXT_PUBLIC_USDC_MINT` | — | Devnet USDC mint (required for `kit`). Demo test mint: `5YL74SkeHqFadiTWfmST2QgMbD27Ujq9QCEeBh164yRx` (6 decimals, authority = deploy wallet `Q3hqyc…`) |
| `NEXT_PUBLIC_SOLVEX_AGENT` | — | Agent address that signs `ejecutar_ruta` (kit mode, SolarExchange) |

## Test ids (E2E contract for owner C)

Source of truth: `app/lib/testids.ts` (`TID`). Renaming one breaks `e2e/`. In mock mode every role is a demo persona (`app/lib/solvex/personas.ts`); pick the signer with `acting-as-select` (options are persona addresses).

| Demo step | Route | Test ids |
| --- | --- | --- |
| Every action | any | `tx-signature` (`data-action` = instruction name, `data-signature`), `tx-explorer-link` (devnet explorer; absent for mock signatures), `tx-error` (`data-error-code`) |
| Adapter | any app screen | `adapter-mode` (`data-mode` = `mock` or `kit`) |
| 1. Create group (`crear_boveda`) | `/split` | `fill-demo-data` (mock), `create-group-form`, `create-group-name`, `create-group-recipient`, `create-group-due-minutes`, `create-group-grace-days`, `create-group-surplus-mode` (now wraps the recurrence field), `create-group-repeat-days`, `create-group-member-wallet-{i}`, `create-group-member-quota-{i}`, `create-group-add-member`, `create-group-submit`, `group-link-{address}` |
| 3. Contribute (`aportar`) | `/split/{address}` | `acting-as-select`, `contribute-form`, `contribute-amount`, `contribute-submit` |
| Pool status | `/split/{address}` | `pool-status` (`data-phase`), `pool-collected`, `pool-target`, `pool-phase`, `member-row-{wallet}`, `member-pending-{wallet}`, `member-surplus-{wallet}` |
| 4. Release (`liberar`) + surplus (`reintegrar_excedente`) | `/split/{address}` | `release-button` (backup to the cron), `refund-surplus-button-{wallet}` |
| Goals + split rule | `/vault` | `goal-form`, `goal-name`, `goal-target`, `goal-due-date`, `goal-submit`, `goal-card-{address}`, `split-rule-form`, `split-rule-share-{i}`, `split-rule-total`, `split-rule-error`, `split-rule-submit` |
| 2. SolarExchange setup | `/exchange` | `payee-vault-create-button`, `quote-origin-rail`, `quote-amount`, `route-option-{id}` (`aria-current`), `route-select-{id}`, `agreement-create-button`, `agreement-accept-button`, `agent-register-route-button`, `agreement-status` |
| 2. Confirm delivery (`confirmar_entrega`) | `/exchange` | `confirm-delivery-button` |
| 5. Divert attempt | `/exchange` | `divert-attempt-button`, `divert-result` (`data-status` = `rejected` or `accepted`) |

## Log

- L1: Document created by the contract scaffold (`odd/tasks/contract.md`). Next step: plan screens per module against the mock adapter.
- L2 (2026-11-28): Prompt B from the user (Persona B). Verbatim in Engram session prompt; key requirements quoted as S24–S31.
- L3 (2026-11-28): T1 done. Pure domain logic in `app/lib/domain/` (money, vault, split, routes). Assumptions (program not implemented yet): due = `cuota + deuda - saldo_favor` (≥0); surplus = `aportado - due`; split floors each share and gives the remainder to the last destination; route fee rounds up. Skills `frontend-design-guidelines`, `number-formatting` and `brand-design` are not installed anywhere (registry, ~/.claude, ~/.agents); no `brand.md`. Next: decide how to add Testing Library (root files), then T3.
- L4 (2026-11-28): User approved "Yes, separate chore PR" for root test tooling. jest-dom pinned to ^7.0.1 (v8 needs vitest 5); jsdom pinned to ^26 (v31 needs Node ≥22.22, CI uses "22"). Node 26 locally shadows jsdom's localStorage; `app/test/setup.ts` adds an in-memory Storage only when missing.
- L5 (2026-11-28): Screens on the mock adapter. Mock mode wraps the shared mock with `withMockPolicyGuard` (app-only): `ejecutar_ruta` enforces agent + allow-list + max amount; `confirmar_entrega` only by the payee and splits the payment by the payee's rule into destination vaults. Split destinations are `Boveda` addresses (assumption until A documents the `repartir_cobro` remaining-accounts layout). Landing built by a parallel writer; Lenis CSS now imported from `lenis/dist/lenis.css`. Brand doc `app/brand.md` written by hand (`brand-design` skill missing). Checks: 110 tests green, `tsc` clean, lint 0 errors (2 pre-existing warnings). Browser: landing and /split render with no console errors; full click-through not done in the browser (covered by `demo-flow.test.tsx`).
- L6 (2026-11-28): Next: push `chore/app-testing-library` and `feat/app` (no credentials here), decide on `next@16.4.6`, then T5 when A publishes the program id.
- L7 (2026-11-28): User approved adding the Next bump to the chore PR. `next` 16.4.3 → 16.4.6 on `chore/app-testing-library` (`7acfc4d`), merged into feat/app (`89195ed`). `npm audit --omit=dev`: 0 vulnerabilities; `next build` passes; 110 tests green.
- L-localnet (2026-11-28): T5 localnet rehearsal of S27 (devnet not deployed yet). `app/lib/solvex/kit-client.integration.test.ts` runs the real `createKitSolvexClient` against the real program on `solana-test-validator`; skipped unless `SOLVEX_LOCALNET_RPC` is set. Run: `SOLVEX_PROGRAM_SO=/path/to/solvex.so bash app/test/localnet/run.sh` (starts the validator, runs the file, stops it). The `.so` must be an SBPF v0 build (`cargo build-sbf --arch v0` from `feat/onchain`): the SBPF v3 build is rejected by validator 3.1.10 (`Program is not deployed`). Scenarios: SolarSplit "Depto 3B" (300 USDC, overpay 120, liberar before due 6019, non-member 6016, liberar, reintegrar_excedente to 0), SolarExchange (agent route, diversion 6034, non-agent/non-payee 2001, `confirmar_entrega` 60/40 = 180/120, closed agreement), `repartir_cobro` 70/30. Adapter bugs found (RED then fixed): (1) `confirmarEntrega` used the async Codama builder, which derives the `regla` PDA when omitted, so a payee without a rule failed with AccountNotInitialized (3012); now the sync builder with `regla` only when the rule exists. (2) `confirmarEntrega` / `repartirCobro` sent no `remaining_accounts` unless the caller built them (the UI does not): InvalidRemainingAccounts (6032); the adapter now derives `[Boveda, ATA]` pairs, writable, from the rule. Devnet: rerun the same file against the Helius URL once the program id is published.
- L8 (2026-11-28): Program deployed and verified on devnet (feat/onchain, merged). Branch `feat/app-devnet` from main: `6c182fd` aligns the UI with on-chain rules (recurrence instead of surplus choice — D4; vault-only split destinations — D8; Anchor 2001 mapped to a clear message, mock guard returns 2001 like the program), 114 tests green. `90366cb`: integration harness funds wallets from SOLVEX_FUNDER_KEYPAIR and uses createClient off-localhost; `bash app/test/devnet/run.sh` (reads .env.local). Localnet run still 3/3. Devnet run blocked by the public RPC rate limit (HTTP 429) → needs a Helius devnet URL in `.env.local` (creating that file was blocked by the auto-mode classifier; the user creates it). Demo test USDC mint created: `5YL74Ske…`.
- L9 (2026-11-28): Devnet integration green (3/3) through Helius from `.env.local`. Two test-infra fixes: `waitForChainTime` reads the `confirmed` slot and retries -32004 "Block not available" (Helius lags on the newest processed slot); off-localhost the tests send with preflight and confirm by HTTP polling, because `createClient` WebSocket confirmations against a remote RPC under Node 26 blocked the event loop and grew to ~13 GB until SIGKILL. The app's browser path still uses `createClient` (native browser WebSocket, unaffected). Localnet still 3/3, unit suite 114 green.
