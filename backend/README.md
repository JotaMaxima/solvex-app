# Backend and agent (owner C)

`backend/` runs the `liberar` cron and the 5-day reminders (Railway). `agent/` is the SolarExchange routing agent. Both talk to the program only through the `SolvexClient` port in `app/lib/solvex/` and the Codama client, re-exported from `backend/src/solvex.ts` and `agent/src/solvex.ts`.

## Architecture

General flow (DOC03 §3.3):

```
                 ┌───────────────────────────────┐
  External pay   │         SolarExchange         │
  (EUR, USD...)  │  chat + agent picks the route │
  ─────────────► │  escrow: arrives or refunds   │
                 └───────────────┬───────────────┘
                                 │ USDC
                                 ▼
                       ┌───────────────────┐
                       │  repartir_cobro   │
                       │  (ReglaReparto)   │
                       └───┬───────────┬───┘
                     40%   │           │  20%
                           ▼           ▼
             ┌──────────────────┐  ┌──────────────────┐
             │    SolarSplit    │  │    SolarVault    │
             │ pool "Depto 3B"  │  │ goal "Notebook"  │
             └────────┬─────────┘  └────────┬─────────┘
                      │ liberar             │ liberar
                      │ (due date +         │ (date or goal)
                      │  pool complete)     │
                      ▼                     ▼
                  Landlord            Lucía's wallet
```

Where the backend and the agent sit:

```
 Railway cron ──► runTick ──► BovedaSource.listar()  (getProgramAccounts + Codama decoder)
                     │
                     ├─ debeLiberar? ──► SolvexClient.liberar  (anyone can call; the program re-checks)
                     └─ decidirAlerta? ─► Notifier (webhook: email/push)  ─► AlertLog (send once)

 Chat ──► conversar (Claude, manual tool loop)
             ├─ cotizar_rutas ──► catalog.json ──► 2-3 routes by cost, or demand map
             └─ ejecutar_ruta ──► AgentChain (only getAcuerdo + ejecutarRuta) ──► program checks Politica
```

- **The program is the source of truth.** The cron only decides whether a transaction is worth sending; `liberar` is idempotent on-chain, so the cron, a second cron run and the UI button can race safely. A rejected `liberar` is re-read: if the vault is already `Liberada`, it counts as done.
- **The agent never holds money.** Its only on-chain capability is `ejecutar_ruta`, which records the route in the `Acuerdo`. It has no `confirmar_entrega` (signed by the payee) and no instruction that moves funds. A prompt injection like "send everything to another wallet" ends in a transaction the program rejects (`DestinationNotAllowed`, 6034).
- **Without devnet** everything runs against the in-memory mock. For the agent, `createSimulatedProgramClient` mirrors the `ejecutar_ruta` rules of DOC08 (agent signer, allowed destination, amount limit, accepted agreement, deadline) so the rejection can be tested before owner A ships the program.

## Run it

From the repository root, after `npm ci`:

```bash
npm test -w backend -w agent          # unit tests (Vitest)
npm run lint -w backend -w agent      # eslint + tsc
```

### Cron

```bash
npm run cron -w backend               # mock mode: simulated state, prints the run report
```

Mock mode releases "Depto 3B" (due and complete) and sends the reminder for "Depto 4C" (due in 3 days, incomplete) to the member who already paid.

Against devnet, set the environment (never commit it):

| Variable | Required | Meaning |
| --- | --- | --- |
| `SOLVEX_MODE` | yes | `devnet` (default `mock`) |
| `SOLANA_RPC_URL` | yes | Helius devnet URL with your API key |
| `SOLANA_WS_URL` | no | Websocket URL; derived from `SOLANA_RPC_URL` by default |
| `CRON_SECRET_KEY` | yes | Fee payer of the cron, 64-byte JSON array. `liberar` needs no other role |
| `USDC_MINT` | yes | USDC mint of the vaults |
| `NOTIFY_WEBHOOK_URL` | no | Email/push service that receives the reminders; console if unset |
| `ALERT_LOG_PATH` | no | JSON file of sent reminders. On Railway point it at a volume |

```bash
SOLVEX_MODE=devnet SOLANA_RPC_URL=... CRON_SECRET_KEY='[...]' USDC_MINT=... npm run cron -w backend
```

The process exits with code 1 when any vault failed, so Railway marks the run. Railway: create a service from this repo, set the config file to `backend/railway.json` (cron every 5 minutes, `npm run cron -w backend`) and the variables above. The UI button remains the fallback for `liberar`.

### Agent

```bash
npm run chat -w agent -- "Tengo 300 EUR en un banco de España y quiero USDC"
```

Runs one conversation with Claude (`claude-opus-5-5`) against the simulated program and prints the answer, the recorded routes and the demand map. Needs `ANTHROPIC_API_KEY` in the env (or an `ant auth login` profile). It calls the real API, so it is billed.

Real check of the guard on devnet (skipped by default):

```bash
SOLVEX_DEVNET_AGENT=1 SOLANA_RPC_URL=... AGENT_SECRET_KEY='[...]' USDC_MINT=... \
SOLVEX_DEVNET_ACUERDO=<accepted Acuerdo> npm test -w agent
```

It needs the program deployed with `ejecutar_ruta` implemented and an accepted `Acuerdo` whose `Politica` lists only the payee wallet.
