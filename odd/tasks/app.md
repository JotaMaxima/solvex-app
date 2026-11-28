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
| T1 | S24 | inline | done | RED: 4 files fail "Cannot find module" → GREEN 37/37 in `app/lib/domain/` |
| T2 | S31 | inline | blocked | Testing Library + jsdom need root `package.json`/`vitest.config.ts` (outside `app/`); waiting on owner decision |
| T3 | S25, S26, S29 | inline | pending | Screens on mock adapter, Motion, explorer links, testids |
| T4 | S30 | inline | pending | Landing with Lenis + GSAP |
| T5 | S27 | inline | pending | Waits on program id (Engram `solvex/contract/program-id`) |
| T6 | S28 | — | pending | Vercel deploy from `main` (human: account/project) |

## Log

- L1: Document created by the contract scaffold (`odd/tasks/contract.md`). Next step: plan screens per module against the mock adapter.
- L2 (2026-11-28): Prompt B from the user (Persona B). Verbatim in Engram session prompt; key requirements quoted as S24–S31.
- L3 (2026-11-28): T1 done. Pure domain logic in `app/lib/domain/` (money, vault, split, routes). Assumptions (program not implemented yet): due = `cuota + deuda - saldo_favor` (≥0); surplus = `aportado - due`; split floors each share and gives the remainder to the last destination; route fee rounds up. Skills `frontend-design-guidelines`, `number-formatting` and `brand-design` are not installed anywhere (registry, ~/.claude, ~/.agents); no `brand.md`. Next: decide how to add Testing Library (root files), then T3.
