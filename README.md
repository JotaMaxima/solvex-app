# Solvex

Programmable vaults on Solana. A vault holds USDC and releases it **only when a rule is met**:

- **SolarSplit** — group pool that pays a fixed recipient at the due date.
- **SolarVault** — savings goal fed automatically by `repartir_cobro`.
- **SolarExchange** — cross-border payment escrow; an AI agent picks the route, the payee confirms delivery.

## Devnet deployment

| | |
| --- | --- |
| Program id | [`EWkGDpqcRYvbDvJJCofHND2UfEdfX5JkyGjvkjgMWR8W`](https://explorer.solana.com/address/EWkGDpqcRYvbDvJJCofHND2UfEdfX5JkyGjvkjgMWR8W?cluster=devnet) |
| Deploy transaction | [`2xttKDTv…`](https://explorer.solana.com/tx/2xttKDTvLxwAgu7gDmLQFPwLcSY3JyLy4egeGsAdAvkzqBcS5koBFo38WrqQLpJ1ev8KuqVpYko9vwRcWEaghe6?cluster=devnet) |
| Upgrade authority | `Q3hqyc93rDXsSMaKV5f2Z6gSde3cuKrP596WJpuPMHy` |
| IDL (Program Metadata, seed `idl`) | `7G8Eo4WUsxwXFUxmDWxsdmvLLiJmjXLEUfLqW8B3d8LZ` — `anchor idl fetch EWkGDpqcRYvbDvJJCofHND2UfEdfX5JkyGjvkjgMWR8W --provider.cluster devnet` |
| Source | `feat/onchain` at `e13db5a`, built with `cargo build-sbf --arch v0` (the default Anchor 1.2 build targets an SBPF version Agave 3.1 rejects) |

## Repository

```
anchor/            Anchor program (Rust), LiteSVM tests, committed IDL (anchor/idl/)
app/               Next.js + @solana/kit
  generated/       Codama client (generated, never edited by hand)
  lib/solvex/      SolvexClient port + mock and kit adapters
agent/             Route agent (SolarExchange) + simulated route catalog
backend/           liberar cron, webhooks, API (Railway)
e2e/               End-to-end demo checks
codama.json        IDL -> TypeScript client
odd/tasks/         Per-owner task documents
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for owners, branches and the IDL rule.

## Data model (CONTRACT v1)

| Account | PDA seeds | Holds |
| --- | --- | --- |
| `Boveda` | `["boveda", creador, id.to_le_bytes()]` | type, state, name, mint, recipient, target, due date, `dias_gracia`, period, surplus mode, up to 10 `Miembro` (`cuota`, `aportado`, `deuda`, `saldo_favor`, approval, refunded flag), pending recipient |
| `Politica` | `["politica", boveda]` | agent key, allowed destinations (max 4), max amount |
| `ReglaReparto` | `["reparto", owner]` | mint, up to 4 destinations in basis points (sum 10000) |
| `Acuerdo` | `["acuerdo", pagador, id.to_le_bytes()]` | payer, payee, mint, amount, currencies, policy, route id, destination, deadline, state |
| Vault / escrow USDC | ATA of the `Boveda` / `Acuerdo` PDA | the funds; only the program moves them |

## Rent

Sizes and rent are measured by `measures_every_account_size_and_rent` in
`anchor/programs/solvex/tests/rent.rs` (run `cargo test --test rent -- --nocapture` from `anchor/`).
Sizes include the 8-byte Anchor discriminator. Rent is `minimum_balance_for_rent_exemption(size)` as
computed by LiteSVM's default `Rent`, and it is returned in full when the account is closed. The
cluster's own rent parameters are authoritative on devnet/mainnet, so re-run the test after a
LiteSVM/Solana upgrade.

| Account | Size | Rent (lamports) | Paid by | Closed by, refunded to |
| --- | --- | --- | --- | --- |
| `Boveda` (10 members) | 883 B | 5,135,880 (~0.0051 SOL) | creator | `cerrar_boveda`, creator |
| Vault USDC ATA | 165 B | 1,488,440 (~0.0015 SOL) | creator | `cerrar_boveda`, creator |
| `Politica` (4 destinations) | 213 B | 1,732,280 (~0.0017 SOL) | creator | `cerrar_boveda`, creator |
| `ReglaReparto` (4 destinations) | 213 B | 1,732,280 (~0.0017 SOL) | rule owner | `cerrar_regla`, owner |
| `Acuerdo` | 255 B | 1,945,640 (~0.0019 SOL) | payer | `confirmar_entrega` / `reembolsar_acuerdo`, payer |
| Escrow USDC ATA | 165 B | 1,488,440 (~0.0015 SOL) | payer | `confirmar_entrega` / `reembolsar_acuerdo`, payer |

## Quick start

```bash
npm ci
npm run anchor-test        # build the program and run the LiteSVM contract tests
npm test                   # app tests
npm run dev                # Next.js on http://localhost:3000
```

Regenerate the contract (owner A only): `npm run contract:regen`.
