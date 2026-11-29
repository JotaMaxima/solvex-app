# e2e

Owner: **C**. The 60-second demo (DOC07) twice: through the app UI (Playwright) and on-chain with real transactions (the signatures for the video). Standalone package (not an npm workspace).

```bash
npm ci --prefix e2e
npx --prefix e2e playwright install chromium   # once, for the UI spec
```

## 1. Seed (wallets, test USDC/EURC, funds)

```bash
npm run seed --prefix e2e                                      # devnet
SOLANA_RPC_URL=http://127.0.0.1:8899 npm run seed --prefix e2e # local validator
```

- Wallets: `autoridad` (fee payer and mint authority), `clienta`, `lucia`, `martin`, `sofia`, `propietario`, `agente`. Each signer gets 0.1 SOL for fees and rent.
- Test mints (6 decimals) EURC and USDC. Balances: clienta 1000 EURC + 1000 USDC, lucia 50 USDC, martin and sofia 300 USDC, propietario an empty USDC account.
- Idempotent: re-running reuses wallets and mints and only tops up.
- Keypairs: `SOLVEX_DEMO_KEYS_DIR` (default `~/.config/solvex/demo`, mode 600), never in the repo. Public output: `e2e/.seed/<cluster>.json` (gitignored).
- The public devnet faucet can refuse airdrops (HTTP 410). The seed then prints the `autoridad` address: fund it with 1 SOL (https://faucet.solana.com) and run it again.

## 2. On-chain demo (signatures for the video)

```bash
npm run demo --prefix e2e                                      # devnet
SOLANA_RPC_URL=http://127.0.0.1:8899 npm run demo --prefix e2e # local validator
```

Runs the 5 steps with the seeded wallets against the deployed program and writes every signature and explorer link to `e2e/.seed/<cluster>-demo.json`:

1. `crear_boveda` Depto 3B (3 members, 300 USDC, due in 2 minutes).
2. Lucía gets paid through SolarExchange: `crear_acuerdo` (200 USDC escrow), `aceptar_acuerdo`, `ejecutar_ruta` (agent), `confirmar_entrega` splitting 50% to Depto 3B and 50% to her Notebook goal in the same transaction.
3. `aportar` in parts: Martín 60 + 60 (20 extra), Sofía 50 + 50.
4. Waits for the due date (cut in the edit), then `liberar` (300 USDC to the landlord) and `reintegrar_excedente` (20 USDC back to Martín).
5. The agent tries `ejecutar_ruta` to another wallet. It is sent without preflight so the rejected transaction lands on-chain: the explorer shows `DestinationNotAllowed` (6034). The script fails if the program ever accepts it.

Re-runnable: each run creates new vaults and replaces Lucía's split rule (one per owner). Each run spends about 0.04 SOL of rent, mostly from Lucía; re-run the seed to top up.

Local run against A's program: `cd anchor/programs/solvex && cargo build-sbf --arch v0`, then `solana-test-validator --reset --bpf-program EWkGDpqcRYvbDvJJCofHND2UfEdfX5JkyGjvkjgMWR8W anchor/target/deploy/solvex.so`.

## 3. UI spec (Playwright)

```bash
npm test --prefix e2e   # starts `npm run dev` (mock adapter) unless E2E_BASE_URL is set
```

`tests/demo-60s.spec.ts` drives the app with owner B's data-testids (`app/lib/testids.ts`): SolarSplit (steps 1, 3, 4, with the clock moved past the due date) and SolarExchange (steps 2 and 5).
