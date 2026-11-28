# e2e

Owner: **C**. End-to-end script of the 60-second demo (DOC07) and the devnet seed. Standalone package (not an npm workspace): install it on its own.

```bash
npm ci --prefix e2e
```

## Demo script (Playwright)

`tests/demo-60s.spec.ts` follows the 5 steps of the video and records the signature of every step.

- It uses the `data-testid` values in [`testids.ts`](testids.ts). Owner B publishes the real list in Engram (`solvex/app/testids`); until then the file holds C's proposal and the spec is **pending** (`test.fixme`).
- When the ids are published and the app runs against devnet:

```bash
npx --prefix e2e playwright install chromium
SOLVEX_TESTIDS=published npm test --prefix e2e        # starts `npm run dev` at the root
E2E_BASE_URL=https://<preview-url> SOLVEX_TESTIDS=published npm test --prefix e2e
```

The run attaches `demo-signatures.json` to the report.

## Seed (wallets, test EURC/USDC, funds)

```bash
npm run seed --prefix e2e                                      # devnet
SOLANA_RPC_URL=http://127.0.0.1:8899 npm run seed --prefix e2e # local validator
```

- Demo wallets: `autoridad` (fee payer and mint authority), `clienta`, `lucia`, `martin`, `sofia`, `propietario`, `agente`.
- Test mints with 6 decimals: EURC and USDC. Balances: clienta 1000 EURC + 1000 USDC, lucia 50 USDC, martin and sofia 300 USDC, propietario an empty USDC account.
- Idempotent: re-running reuses the wallets and mints and only tops up what is missing.
- Keypairs go to `SOLVEX_DEMO_KEYS_DIR` (default `~/.config/solvex/demo`, mode 600). They never go to the repo.
- Public output (addresses, mints, signatures with explorer links): `e2e/.seed/<cluster>.json`, gitignored.
- The public devnet faucet can refuse airdrops (it answered HTTP 410 on 2026-11-28). The seed then prints the `autoridad` address: fund it with 1 SOL (https://faucet.solana.com or `solana transfer`) and run it again. With Helius, set `SOLANA_RPC_URL` to your Helius devnet URL; the API key stays in the env.
