# backend — Solvex backend, route agent and e2e (owner C)

Objective: `liberar` cron, alerts and webhooks (Railway), the SolarExchange route agent, and the e2e demo checks. Branch: `feat/backend`. Delivery: PRs to `main` with CI green. Test runner: `vitest` per workspace (`npm test -w backend -w agent`).

Import the contract only from `backend/src/solvex.ts` / `agent/src/solvex.ts`. Start against `createMockSolvexClient`; route data lives in `agent/routes/catalog.json`.

## Specs

Copied verbatim from DOC03-1 (Propuesta) and DOC07-1 (Alcance y Demo).

- S1 (DOC07, prioridades). "**Prioridad 3:** catálogo de rutas de SolarExchange con los rieles reales (SEPA, Pix, SPEI, CVU)."
- S2 (DOC07, demo). "**50–60 s:** cierre de seguridad: se intenta que el agente \"mande todo a otra wallet\" y el programa rechaza la transacción."
- S3 (DOC07, demo). "**Demo extendida (≈ 3 minutos):** solo para el pitch en vivo; incluye la conversación con el agente y la comparación de rutas."
- S4 (DOC07, demo). "Cada paso muestra la firma de la transacción en el explorador de bloques. El tramo de espera del vencimiento se corta en la edición, pero las transacciones son reales."
- S5 (DOC03 §3.1). "RPC | Proveedor como **Helius** (no el endpoint público) | Límites más altos y webhooks"
- S6 (DOC03 §3.1). "Automatización | **Cron en Railway** (vía principal); botón en la UI como respaldo | Disparar `liberar` al vencimiento"
- S7 (DOC03 §3.1). "Agente de IA | LLM con herramientas (*tool calling*) | Negociar el pago y elegir rutas en SolarExchange"
- S8 (DOC03 §3.1). "Backend | **Railway** | API, cron, webhooks de Helius y clave de sesión del agente"
- S9 (DOC03 §2.1). "**Alerta 5 días antes del cobro:** el backend (cron en Railway) lee el estado on-chain del grupo y envía una notificación (email o push) a los que ya pagaron, preguntando si quieren aportar dinero extra para completar el pago. Es una notificación off-chain: no mueve fondos."
- S10 (DOC03 §2.3). "Quien paga y quien cobra hablan en un chat con el agente. Quien paga dice qué tiene (\"euros en un banco de España\"); quien cobra dice qué quiere (\"pesos en mi cuenta de Argentina\")."
- S11 (DOC03 §2.3). "El agente arma 2 o 3 rutas y les muestra a los dos lo mismo: cuánto cuesta, cuánto llega y en cuánto tiempo. Ejemplo: euros por SEPA → EURC → USDC en Solana → pesos por transferencia a un CVU."
- S12 (DOC03 §2.3). "Cuando los dos aceptan, se crea un **acuerdo de pago** en Solana con el monto, la ruta y un plazo. La cotización queda fija por unos minutos."
- S13 (DOC03 §2.3). "El agente elige la ruta y llama `ejecutar_ruta`, que **solo la registra en el `Acuerdo` y no mueve fondos**. El programa valida que el destino esté en la lista permitida de `Politica` (la wallet de quien cobra o una dirección de depósito de un proveedor ligada a quien cobra) y que el monto no supere el máximo."
- S14 (DOC03 §2.3). "**El agente nunca custodia la plata.** Decide la ruta, pero solo puede llamar a una instrucción (`ejecutar_ruta`) que el programa limita: destinos permitidos y montos máximos. Si alguien engaña al agente con instrucciones escondidas (prompt injection), igual no puede vaciar la bóveda."
- S15 (DOC03 §2.3). "**Límite que hay que decir con honestidad en el pitch:** la parte on-chain no depende de confiar en nadie. La conversión a pesos (CVU) depende del proveedor con licencia, y ningún programa puede verificar una transferencia bancaria."
- S16 (DOC03 §2.3). "**En el MVP:** la ruta termina on-chain, en la wallet de quien cobra. La garantía de \"llega o se devuelve\" se cumple completa dentro de Solana. La conversión a moneda local es un paso aparte que hace quien cobra con un proveedor con licencia."
- S17 (DOC03 §2.3). "**Cuando no hay ruta:** el agente lo dice, ofrece alternativas (recibir USDC en una wallet, llegar a dólares en lugar de moneda local, o un intercambio P2P protegido por escrow) y registra el corredor pedido en un **mapa de demanda**, que después sirve para buscar alianzas con fintechs y bancos."
- S18 (DOC03 §3.2, reglas de diseño). "Un programa de Solana **no se ejecuta solo en una fecha**: `liberar` lo dispara cualquiera, pero el programa solo lo acepta si se cumple la regla. Por eso quien dispara no puede hacer trampa."
- S19 (DOC03 §3.2, reglas de diseño). "`liberar` es **idempotente**: cambia el estado a `Liberada` y rechaza un segundo llamado. No importa si el cron y un usuario lo disparan al mismo tiempo."
- S20 (DOC03 §5.5). "**Reglas para no perder la confianza:** la ruta se elige por lo que le conviene al usuario, no por el referido (y si una ruta paga referido, se muestra)."

## Tasks

| ID | Specs | Route | Status | Evidence |
| --- | --- | --- | --- | --- |

## Log

- L1: Document created by the contract scaffold (`odd/tasks/contract.md`). Next step: plan the `liberar` cron and the agent tools against the mock adapter and the simulated catalog.
