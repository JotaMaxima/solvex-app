import Anthropic from "@anthropic-ai/sdk";
import type { LlmPort } from "./agent";

export const MODELO = "claude-opus-5-5";

/**
 * Claude behind the agent. Credentials come from the environment
 * (`ANTHROPIC_API_KEY` on Railway), never from the repo. Server-side refusal
 * fallback is on so a declined turn is retried on a fallback model.
 */
export function createClaudeLlm(options: { client?: Anthropic; model?: string } = {}): LlmPort {
  let client = options.client;
  const model = options.model ?? MODELO;
  return {
    async crear({ system, messages, tools }) {
      client ??= new Anthropic();
      const respuesta = await client.beta.messages.create({
        model,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        system,
        messages,
        tools,
      });
      return { content: respuesta.content, stop_reason: respuesta.stop_reason };
    },
  };
}
