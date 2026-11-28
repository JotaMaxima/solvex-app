// Talk to the SolarExchange agent against the simulated program (no devnet).
// Uses Claude: needs ANTHROPIC_API_KEY (or an `ant auth login` profile).
//   npm run chat -w agent -- "Tengo 300 EUR en un banco de España, quiero USDC"
import { conversar } from "./agent";
import { restringirAlAgente } from "./agent-chain";
import { catalogo } from "./catalog";
import { createClaudeLlm } from "./claude-llm";
import { createMemoryDemandMap } from "./demand-map";
import { W, escenarioAcuerdo, programaComo } from "./demo-scenario";
import { crearHerramientas } from "./tools";

const pedido = process.argv.slice(2).join(" ") || "Tengo 300 EUR en un banco de España y quiero recibir USDC en mi wallet.";
const escenario = await escenarioAcuerdo();
const mapaDemanda = createMemoryDemandMap();
const herramientas = crearHerramientas({
  chain: restringirAlAgente(programaComo(W.agente, escenario)),
  catalogo,
  mapaDemanda,
});

const resultado = await conversar({
  llm: createClaudeLlm(),
  herramientas,
  mensajes: [
    {
      role: "user",
      content: `Acuerdo ${escenario.acuerdo} (aceptado). Wallet de quien cobra: ${W.lucia}.\n\n${pedido}`,
    },
  ],
});

console.log(resultado.respuesta);
console.log(JSON.stringify({ ejecuciones: resultado.ejecuciones, mapaDemanda: await mapaDemanda.listar() }, null, 2));
