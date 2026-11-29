#!/usr/bin/env bash
# Localnet rehearsal: runs the real-adapter integration tests against the real Solvex
# program on a local solana-test-validator (devnet is not deployed yet).
#
# Usage (from anywhere):
#   SOLVEX_PROGRAM_SO=/path/to/solvex.so bash app/test/localnet/run.sh
#
# SOLVEX_PROGRAM_SO: prebuilt program from feat/onchain (`anchor build` there).
#                    Defaults to ./solvex.so next to this script, if present.
# The test setup creates a fresh 6-decimal test USDC mint on the validator and funds
# fresh wallets; set SOLVEX_LOCALNET_MINT to reuse an existing mint instead.
# The validator ledger lives in a mktemp dir (removed on exit); the validator is
# stopped by a trap. No keypairs are written to the repository.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
SO="${SOLVEX_PROGRAM_SO:-$(dirname "${BASH_SOURCE[0]}")/solvex.so}"
PROGRAM_ID="EWkGDpqcRYvbDvJJCofHND2UfEdfX5JkyGjvkjgMWR8W"
PORT="${SOLVEX_LOCALNET_PORT:-8899}"
RPC="http://127.0.0.1:${PORT}"

[ -f "$SO" ] || { echo "Program binary not found: $SO (set SOLVEX_PROGRAM_SO)" >&2; exit 1; }

LEDGER="$(mktemp -d)"
LOG="$LEDGER/validator.log"
VALIDATOR_PID=""
cleanup() {
  [ -n "$VALIDATOR_PID" ] && kill "$VALIDATOR_PID" 2>/dev/null && wait "$VALIDATOR_PID" 2>/dev/null || true
  rm -rf "$LEDGER"
}
trap cleanup EXIT INT TERM

solana-test-validator --reset --quiet --ledger "$LEDGER/ledger" \
  --rpc-port "$PORT" --faucet-port "$((PORT + 1000))" \
  --bpf-program "$PROGRAM_ID" "$SO" >"$LOG" 2>&1 &
VALIDATOR_PID=$!

for _ in $(seq 1 60); do
  solana cluster-version --url "$RPC" >/dev/null 2>&1 && break
  kill -0 "$VALIDATOR_PID" 2>/dev/null || { cat "$LOG" >&2; echo "Validator exited early" >&2; exit 1; }
  sleep 1
done
solana cluster-version --url "$RPC" >/dev/null 2>&1 || { echo "Validator did not start" >&2; exit 1; }

cd "$ROOT"
SOLVEX_LOCALNET_RPC="$RPC" npx vitest run app/lib/solvex/kit-client.integration.test.ts
