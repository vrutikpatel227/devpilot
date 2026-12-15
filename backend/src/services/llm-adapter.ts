import { env } from "../config/env";
import { maskSecrets } from "../security/secret-masker";

export type AIProvider =
  | "openai"
  | "openrouter"
  | "groq"
  | "mistral"
  | "together"
  | "deepseek"
  | "custom"
  | "anthropic"
  | "gemini";

const OPENAI_COMPAT_URLS: Record<string, string> = {
  openai: "https://api.openai.com/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
  groq: "https://api.groq.com/openai/v1/chat/completions",
  mistral: "https://api.mistral.ai/v1/chat/completions",
  together: "https://api.together.xyz/v1/chat/completions",
  deepseek: "https://api.deepseek.com/v1/chat/completions",
};

export interface LLMCompletionResult {
  usedExternalModel: boolean;
  provider: string;
  model: string;
  text: string;
  error?: string;
}

/**
 * Provider-independent model adapter.
 * Supports direct runtime configuration from the dashboard (including free-tier providers)
 * OR optional .env config.
 */
export class LLMAdapter {
  private runtimeProvider: AIProvider | null = null;
  private runtimeModel: string | null = null;
  private runtimeApiKey: string | null = null;
  private runtimeBaseUrl: string | null = null;

  setRuntimeConfig(config: {
    provider: AIProvider;
    model: string;
    apiKey: string;
    baseUrl?: string;
  }) {
    this.runtimeProvider = config.provider;
    this.runtimeModel = config.model.trim();
    this.runtimeApiKey = config.apiKey.trim();
    this.runtimeBaseUrl = config.baseUrl?.trim() || null;
  }

  clearRuntimeConfig() {
    this.runtimeProvider = null;
    this.runtimeModel = null;
    this.runtimeApiKey = null;
    this.runtimeBaseUrl = null;
  }

  private resolveActiveConfig(): {
    provider: AIProvider;
    model: string;
    apiKey: string;
    baseUrl: string | null;
    source: "dashboard" | "env" | "none";
  } {
    if (this.runtimeApiKey && this.runtimeProvider && this.runtimeModel) {
      return {
        provider: this.runtimeProvider,
        model: this.runtimeModel,
        apiKey: this.runtimeApiKey,
        baseUrl: this.runtimeBaseUrl,
        source: "dashboard",
      };
    }
    if (env.AI_API_KEY && env.AI_API_KEY.trim().length > 0) {
      return {
        provider: env.AI_PROVIDER,
        model: env.AI_MODEL,
        apiKey: env.AI_API_KEY.trim(),
        baseUrl: null,
        source: "env",
      };
    }
    return {
      provider: env.AI_PROVIDER,
      model: env.AI_MODEL,
      apiKey: "",
      baseUrl: null,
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
      baseUrl: active.baseUrl ?? undefined,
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

      if (active.provider === "gemini") {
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
      }

      // OpenAI & all OpenAI-compatible providers (OpenRouter, Groq, Mistral, Together, DeepSeek, Custom)
      const endpoint =
        active.provider === "custom"
          ? active.baseUrl || "https://api.openai.com/v1/chat/completions"
          : OPENAI_COMPAT_URLS[active.provider] ||
            "https://api.openai.com/v1/chat/completions";

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${active.apiKey}`,
      };
      if (active.provider === "openrouter") {
        headers["HTTP-Referer"] = "https://devpilot-frontend-ghjg.onrender.com";
        headers["X-Title"] = "DevPilot AI";
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers,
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
        throw new Error(`${active.provider} API returned HTTP ${res.status}`);
      }
      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      return {
        usedExternalModel: true,
        provider: active.provider,
        model: active.model,
        text: json.choices?.[0]?.message?.content ?? "",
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
