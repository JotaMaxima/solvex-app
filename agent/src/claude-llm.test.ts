import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { createClaudeLlm, MODELO } from "./claude-llm";

describe("createClaudeLlm", () => {
  it("calls Claude with the agent tools, the refusal fallback and an explicit effort", async () => {
    const create = vi.fn(async () => ({ content: [{ type: "text", text: "hola" }], stop_reason: "end_turn" }));
    const client = { beta: { messages: { create } } } as unknown as Anthropic;
    const tools = [{ name: "ejecutar_ruta", input_schema: { type: "object" as const } }];

    const respuesta = await createClaudeLlm({ client }).crear({
      system: "sys",
      messages: [{ role: "user", content: "hola" }],
      tools,
    });

    expect(MODELO).toBe("claude-opus-5-5");
    expect(create).toHaveBeenCalledWith({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium" },
      system: "sys",
      messages: [{ role: "user", content: "hola" }],
      tools,
    });
    expect(respuesta).toEqual({ content: [{ type: "text", text: "hola" }], stop_reason: "end_turn" });
  });
});
