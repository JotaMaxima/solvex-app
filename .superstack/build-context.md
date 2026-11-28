# Build context

- stack: create-solana-dapp `nextjs-anchor` template; Anchor 1.2.2 (solana-v4 cohort), Solana CLI 4.1.2, LiteSVM 0.18.2, @solana/kit 6, Codama (renderers-js 1.7.1), vitest 3, npm workspaces (`backend`, `agent`).
- architecture: single Anchor program `solvex` (CONTRACT v1, bodies stubbed with `NotImplemented`); hexagonal `SolvexClient` port in `app/lib/solvex/` with mock (in-memory) and kit (real) adapters shared by app, backend and agent.
- build_status: { mvp_complete: false, tests_passing: true, devnet_deployed: false }
