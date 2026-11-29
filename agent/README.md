# agent

SolarExchange routing agent (owner C). Architecture, guard and how to run it: [backend/README.md](../backend/README.md).

- `src/routing.ts`: 2 or 3 routes from `routes/catalog.json`, cheapest first; unserved corridors go to the demand map.
- `src/tools.ts`: the whole tool surface (`cotizar_rutas`, `ejecutar_ruta`).
- `src/agent-chain.ts`: the only on-chain capability (`getAcuerdo`, `ejecutarRuta`).
- `src/agent.ts` + `src/claude-llm.ts`: manual tool loop on Claude.
- `src/simulated-program.ts`: `ejecutar_ruta` rules mirrored for tests before devnet.
