#!/usr/bin/env bash
# Devnet run: the real-adapter integration tests against the deployed Solvex program
# (EWkGDpqcRYvbDvJJCofHND2UfEdfX5JkyGjvkjgMWR8W). Real transactions; costs ~0.5 SOL of
# devnet SOL per run (rent of the accounts the scenarios create, paid to fresh wallets).
#
# Usage:
#   bash app/test/devnet/run.sh
#
# SOLVEX_INTEGRATION_RPC  RPC URL (default: NEXT_PUBLIC_HELIUS_RPC_URL from the env or .env.local,
#                         else public devnet, which rate-limits these tests with HTTP 429).
# SOLVEX_FUNDER_KEYPAIR   Solana CLI keypair that funds the test wallets and is the
#                         authority of the fresh test USDC mint (default: ~/.config/solana/id.json).
# No keypairs are written to the repository.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
# Same variables the app reads; .env.local is git-ignored.
if [ -f "$ROOT/.env.local" ]; then set -a; . "$ROOT/.env.local"; set +a; fi
export SOLVEX_INTEGRATION_RPC="${SOLVEX_INTEGRATION_RPC:-${NEXT_PUBLIC_HELIUS_RPC_URL:-https://api.devnet.solana.com}}"
export SOLVEX_FUNDER_KEYPAIR="${SOLVEX_FUNDER_KEYPAIR:-$HOME/.config/solana/id.json}"

[ -f "$SOLVEX_FUNDER_KEYPAIR" ] || { echo "Funder keypair not found: $SOLVEX_FUNDER_KEYPAIR" >&2; exit 1; }

cd "$ROOT"
npx vitest run ${SOLVEX_TEST_FILE:-app/lib/solvex/kit-client.integration.test.ts} --testTimeout 180000 --hookTimeout 180000 "$@"
