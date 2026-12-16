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

export const PROVIDER_DEFAULT_MODELS: Record<AIProvider, string> = {
  openrouter: "openrouter/free",
  groq: "llama-3.3-70b-versatile",
  mistral: "mistral-small-latest",
  together: "meta-llama/Llama-3.3-70B-Instruct-Turbo-Free",
  deepseek: "deepseek-chat",
  custom: "gpt-4o-mini",
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-sonnet-latest",
  gemini: "gemini-2.5-flash",
};

const PROVIDER_FALLBACK_MODELS: Partial<Record<AIProvider, string>> = {
  groq: "llama-3.1-8b-instant",
  openrouter: "meta-llama/llama-3.3-70b-instruct:free",
};

const OPENAI_COMPAT_URLS: Record<string, string> = {
  openai: "https://api.openai.com/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
  groq: "https://api.groq.com/openai/v1/chat/completions",
  mistral: "https://api.mistral.ai/v1/chat/completions",
  together: "https://api.together.xyz/v1/chat/completions",
  deepseek: "https://api.deepseek.com/v1/chat/completions",
};

export interface LLMAttachment {
  name: string;
  mimeType: string;
  kind: "image" | "pdf" | "text";
  dataUrl?: string;
  textContent?: string;
}

export interface LLMCompletionResult {
  usedExternalModel: boolean;
  provider: string;
  model: string;
  text: string;
  error?: string;
}

/**
 * Provider-independent model adapter.
 * Supports direct runtime configuration from the dashboard (only Provider + API Key required)
 * OR optional .env config.
 */
export class LLMAdapter {
  private runtimeProvider: AIProvider | null = null;
  private runtimeModel: string | null = null;
  private runtimeApiKey: string | null = null;
  private runtimeBaseUrl: string | null = null;

  setRuntimeConfig(config: {
    provider: AIProvider;
    model?: string;
    apiKey: string;
    baseUrl?: string;
  }) {
    this.runtimeProvider = config.provider;
    this.runtimeModel =
      config.model && config.model.trim().length > 0
        ? config.model.trim()
        : PROVIDER_DEFAULT_MODELS[config.provider];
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
    if (this.runtimeApiKey && this.runtimeProvider) {
      return {
        provider: this.runtimeProvider,
        model: this.runtimeModel || PROVIDER_DEFAULT_MODELS[this.runtimeProvider],
        apiKey: this.runtimeApiKey,
        baseUrl: this.runtimeBaseUrl,
        source: "dashboard",
      };
    }
    if (env.AI_API_KEY && env.AI_API_KEY.trim().length > 0) {
      return {
        provider: env.AI_PROVIDER,
        model: env.AI_MODEL || PROVIDER_DEFAULT_MODELS[env.AI_PROVIDER],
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

  private async callOpenAiCompatible(
    endpoint: string,
    provider: AIProvider,
    model: string,
    apiKey: string,
    systemPrompt: string,
    userPrompt: string,
    imageAttachments: LLMAttachment[] = []
  ): Promise<{ ok: boolean; status: number; text: string; error?: string }> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    };
    if (provider === "openrouter") {
      headers["HTTP-Referer"] = "https://devpilot-frontend-ghjg.onrender.com";
      headers["X-Title"] = "DevPilot AI";
    }

    const supportsVision =
      provider === "openai" || provider === "openrouter" || provider === "custom";
    const userContent: unknown =
      supportsVision && imageAttachments.length > 0
        ? [
            { type: "text", text: userPrompt },
            ...imageAttachments
              .filter((img) => img.dataUrl)
              .map((img) => ({
                type: "image_url",
                image_url: { url: img.dataUrl },
              })),
          ]
        : userPrompt;

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userContent },
        ],
        temperature: 0.2,
      }),
    });

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errJson = (await res.json()) as {
          error?: { message?: string };
          message?: string;
        };
        const msg = errJson?.error?.message || errJson?.message;
        if (msg) detail = `${detail}: ${msg}`;
      } catch {
        // Ignore JSON parse error
      }
      return { ok: false, status: res.status, text: "", error: `${provider} API (${detail})` };
    }

    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    return {
      ok: true,
      status: res.status,
      text: json.choices?.[0]?.message?.content ?? "",
    };
  }

  async complete(
    systemPrompt: string,
    userPrompt: string,
    attachments: LLMAttachment[] = []
  ): Promise<LLMCompletionResult> {
    const safeUserPrompt = maskSecrets(userPrompt);
    const active = this.resolveActiveConfig();
    const imageAttachments = attachments.filter((a) => a.kind === "image" && a.dataUrl);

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

      const endpoint =
        active.provider === "custom"
          ? active.baseUrl || "https://api.openai.com/v1/chat/completions"
          : OPENAI_COMPAT_URLS[active.provider] ||
            "https://api.openai.com/v1/chat/completions";

      const first = await this.callOpenAiCompatible(
        endpoint,
        active.provider,
        active.model,
        active.apiKey,
        systemPrompt,
        safeUserPrompt,
        imageAttachments
      );
      if (first.ok) {
        return {
          usedExternalModel: true,
          provider: active.provider,
          model: active.model,
          text: first.text,
        };
      }

      // Automatic fallback if a model returns 404/400 on free-tier routers
      const fallbackModel = PROVIDER_FALLBACK_MODELS[active.provider];
      if ((first.status === 404 || first.status === 400) && fallbackModel && fallbackModel !== active.model) {
        const retry = await this.callOpenAiCompatible(
          endpoint,
          active.provider,
          fallbackModel,
          active.apiKey,
          systemPrompt,
          safeUserPrompt,
          imageAttachments
        );
        if (retry.ok) {
          return {
            usedExternalModel: true,
            provider: active.provider,
            model: fallbackModel,
            text: retry.text,
          };
        }
      }

      throw new Error(first.error || `${active.provider} API returned HTTP ${first.status}`);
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
