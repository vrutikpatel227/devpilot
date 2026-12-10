import { env } from "../config/env";
import { maskSecrets } from "../security/secret-masker";

export type AIProvider = "openai" | "anthropic" | "gemini";

export interface LLMCompletionResult {
  usedExternalModel: boolean;
  provider: string;
  model: string;
  text: string;
  error?: string;
}

/**
 * Provider-independent model adapter.
 * Supports direct runtime configuration from the dashboard OR optional .env config.
 */
export class LLMAdapter {
  private runtimeProvider: AIProvider | null = null;
  private runtimeModel: string | null = null;
  private runtimeApiKey: string | null = null;

  setRuntimeConfig(config: {
    provider: AIProvider;
    model: string;
    apiKey: string;
  }) {
    this.runtimeProvider = config.provider;
    this.runtimeModel = config.model.trim();
    this.runtimeApiKey = config.apiKey.trim();
  }

  clearRuntimeConfig() {
    this.runtimeProvider = null;
    this.runtimeModel = null;
    this.runtimeApiKey = null;
  }

  private resolveActiveConfig(): {
    provider: AIProvider;
    model: string;
    apiKey: string;
    source: "dashboard" | "env" | "none";
  } {
    if (this.runtimeApiKey && this.runtimeProvider && this.runtimeModel) {
      return {
        provider: this.runtimeProvider,
        model: this.runtimeModel,
        apiKey: this.runtimeApiKey,
        source: "dashboard",
      };
    }
    if (env.AI_API_KEY && env.AI_API_KEY.trim().length > 0) {
      return {
        provider: env.AI_PROVIDER,
        model: env.AI_MODEL,
        apiKey: env.AI_API_KEY.trim(),
        source: "env",
      };
    }
    return {
      provider: env.AI_PROVIDER,
      model: env.AI_MODEL,
      apiKey: "",
      source: "none",
    };
  }

  isConfigured(): boolean {
    return this.resolveActiveConfig().source !== "none";
  }

  getStatus() {
    const active = this.resolveActiveConfig();
    return {
      provider: active.provider,
      model: active.model,
      configured: active.source !== "none",
      source: active.source,
    };
  }

  async complete(systemPrompt: string, userPrompt: string): Promise<LLMCompletionResult> {
    const safeUserPrompt = maskSecrets(userPrompt);
    const active = this.resolveActiveConfig();

    if (active.source === "none") {
      return {
        usedExternalModel: false,
        provider: active.provider,
        model: active.model,
        text: "",
        error:
          "No AI API key configured. Using deterministic local intent routing (or connected MCP client).",
      };
    }

    try {
      if (active.provider === "openai") {
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${active.apiKey}`,
          },
          body: JSON.stringify({
            model: active.model,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: safeUserPrompt },
            ],
            temperature: 0.2,
          }),
        });
        if (!res.ok) {
          throw new Error(`OpenAI API returned HTTP ${res.status}`);
        }
        const json = (await res.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        return {
          usedExternalModel: true,
          provider: "openai",
          model: active.model,
          text: json.choices?.[0]?.message?.content ?? "",
        };
      }

      if (active.provider === "anthropic") {
        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": active.apiKey,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model: active.model,
            max_tokens: 1024,
            system: systemPrompt,
            messages: [{ role: "user", content: safeUserPrompt }],
          }),
        });
        if (!res.ok) {
          throw new Error(`Anthropic API returned HTTP ${res.status}`);
        }
        const json = (await res.json()) as {
          content?: { text?: string }[];
        };
        return {
          usedExternalModel: true,
          provider: "anthropic",
          model: active.model,
          text: json.content?.[0]?.text ?? "",
        };
      }

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          active.model
        )}:generateContent?key=${encodeURIComponent(active.apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [{ text: `${systemPrompt}\n\n${safeUserPrompt}` }],
              },
            ],
          }),
        }
      );
      if (!res.ok) {
        throw new Error(`Gemini API returned HTTP ${res.status}`);
      }
      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      return {
        usedExternalModel: true,
        provider: "gemini",
        model: active.model,
        text: json.candidates?.[0]?.content?.parts?.[0]?.text ?? "",
      };
    } catch (err) {
      return {
        usedExternalModel: false,
        provider: active.provider,
        model: active.model,
        text: "",
        error: err instanceof Error ? err.message : "LLM request failed.",
      };
    }
  }
}
