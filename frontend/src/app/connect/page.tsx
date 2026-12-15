"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Database,
  KeyRound,
  Link2,
  PlugZap,
  Plus,
  RefreshCw,
  Save,
  Server,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { API_BASE_URL, apiFetch } from "@/lib/api";

type ProviderId =
  | "openrouter"
  | "groq"
  | "mistral"
  | "together"
  | "deepseek"
  | "custom"
  | "openai"
  | "anthropic"
  | "gemini";

const DEFAULT_MODELS: Record<ProviderId, string> = {
  openrouter: "meta-llama/llama-3.3-70b-instruct:free",
  groq: "llama-3.3-70b-versatile",
  mistral: "mistral-small-latest",
  together: "meta-llama/Llama-3.3-70B-Instruct-Turbo-Free",
  deepseek: "deepseek-chat",
  custom: "llama3.1",
  openai: "gpt-4o",
  anthropic: "claude-3-7-sonnet-latest",
  gemini: "gemini-2.5-flash",
};

interface DevBridgeStatusState {
  connected: boolean;
  configured: boolean;
  source: "dashboard" | "env" | "none";
  url: string;
  availableTools: string[];
  error?: string;
}

export default function ConnectAIPage() {
  const { backendHealth, pushToast } = useDevPilot();
  const [clientTab, setClientTab] = useState<"chatgpt" | "cursor" | "claude">("chatgpt");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Option 1: Direct MCP Key Generation
  const [keyLabel, setKeyLabel] = useState("ChatGPT Connector");
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [generatingKey, setGeneratingKey] = useState(false);

  // Option 2: Direct Dashboard DevBridge MCP Connection (.env optional)
  const [bridgeUrl, setBridgeUrl] = useState("");
  const [bridgeToken, setBridgeToken] = useState("");
  const [savingBridge, setSavingBridge] = useState(false);
  const [bridgeStatus, setBridgeStatus] = useState<DevBridgeStatusState | null>(null);

  // Option 3: Direct Dashboard AI API Key Config (.env optional)
  const [provider, setProvider] = useState<ProviderId>("openrouter");
  const [model, setModel] = useState(DEFAULT_MODELS.openrouter);
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [savingLlm, setSavingLlm] = useState(false);
  const [llmStatus, setLlmStatus] = useState<{
    provider: string;
    model: string;
    baseUrl?: string;
    configured: boolean;
    source?: string;
  } | null>(null);

  // Option 3: Direct Neon PostgreSQL Connection (.env optional)
  const [neonUrl, setNeonUrl] = useState("");
  const [savingDb, setSavingDb] = useState(false);
  const [migratingDb, setMigratingDb] = useState(false);
  const [dbStatus, setDbStatus] = useState<{
    mode: string;
    connected: boolean;
    provider: string;
    detail: string;
  } | null>(null);

  useEffect(() => {
    if (!backendHealth?.ok) return;
    apiFetch<DevBridgeStatusState>("/api/config/devbridge")
      .then((b) => setBridgeStatus(b))
      .catch(() => {});
    apiFetch<{
      provider: string;
      model: string;
      baseUrl?: string;
      configured: boolean;
      source?: string;
    }>("/api/config/llm")
      .then((s) => setLlmStatus(s))
      .catch(() => {});
    apiFetch<{
      mode: string;
      connected: boolean;
      provider: string;
      detail: string;
    }>("/api/config/database")
      .then((d) => setDbStatus(d))
      .catch(() => {});
  }, [backendHealth?.ok]);

  function copyText(id: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
    pushToast({ title: "Copied to clipboard", variant: "info" });
  }

  async function handleGenerateKey() {
    setGeneratingKey(true);
    try {
      const res = await apiFetch<{ rawKey: string }>("/api/mcp-keys", {
        method: "POST",
        body: JSON.stringify({ label: keyLabel || "ChatGPT Connector" }),
      });
      setGeneratedKey(res.rawKey);
      pushToast({
        title: "MCP Key Generated",
        description: "Automatically filled into the snippets below.",
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Backend required",
        description:
          err instanceof Error ? err.message : "Start backend on localhost:4100.",
        variant: "error",
      });
    } finally {
      setGeneratingKey(false);
    }
  }

  async function handleSaveBridge(e: React.FormEvent) {
    e.preventDefault();
    if (!bridgeUrl.trim()) return;
    setSavingBridge(true);
    try {
      const status = await apiFetch<DevBridgeStatusState>("/api/config/devbridge", {
        method: "POST",
        body: JSON.stringify({
          url: bridgeUrl.trim(),
          token: bridgeToken.trim() || undefined,
        }),
      });
      setBridgeStatus(status);
      if (status.connected) {
        setBridgeUrl("");
        setBridgeToken("");
        pushToast({
          title: "DevBridge MCP Connected",
          description: `${status.availableTools.length} workspace tools ready.`,
          variant: "success",
        });
      } else {
        pushToast({
          title: "DevBridge saved, waiting for connection",
          description: status.error || "Check DevBridge URL.",
          variant: "warning",
        });
      }
    } catch (err) {
      pushToast({
        title: "Failed to connect DevBridge",
        description: err instanceof Error ? err.message : "Invalid DevBridge URL.",
        variant: "error",
      });
    } finally {
      setSavingBridge(false);
    }
  }

  async function handleReconnectBridge() {
    setSavingBridge(true);
    try {
      const status = await apiFetch<DevBridgeStatusState>("/api/devbridge/connect", {
        method: "POST",
      });
      setBridgeStatus(status);
      pushToast({
        title: status.connected ? "DevBridge Reconnected" : "DevBridge Offline",
        description: status.connected
          ? `${status.availableTools.length} tools synced.`
          : status.error,
        variant: status.connected ? "success" : "warning",
      });
    } catch {
      pushToast({ title: "Reconnect failed", variant: "error" });
    } finally {
      setSavingBridge(false);
    }
  }

  async function handleClearBridge() {
    try {
      const status = await apiFetch<DevBridgeStatusState>("/api/config/devbridge", {
        method: "DELETE",
      });
      setBridgeStatus(status);
      pushToast({ title: "Dashboard DevBridge URL cleared", variant: "info" });
    } catch {
      pushToast({ title: "Failed to clear DevBridge config", variant: "error" });
    }
  }

  async function handleSaveLlm(e: React.FormEvent) {
    e.preventDefault();
    if (!apiKey.trim()) return;
    setSavingLlm(true);
    try {
      const status = await apiFetch<{
        provider: string;
        model: string;
        baseUrl?: string;
        configured: boolean;
        source?: string;
      }>("/api/config/llm", {
        method: "POST",
        body: JSON.stringify({
          provider,
          model: model.trim(),
          apiKey: apiKey.trim(),
          baseUrl: provider === "custom" && baseUrl.trim() ? baseUrl.trim() : undefined,
        }),
      });
      setLlmStatus(status);
      setApiKey("");
      pushToast({
        title: "AI Provider Connected from Dashboard",
        description: `${status.provider} (${status.model}) is now active.`,
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Failed to save AI config",
        description: err instanceof Error ? err.message : "Check backend connection.",
        variant: "error",
      });
    } finally {
      setSavingLlm(false);
    }
  }

  async function handleClearLlm() {
    try {
      const status = await apiFetch<{
        provider: string;
        model: string;
        configured: boolean;
        source?: string;
      }>("/api/config/llm", { method: "DELETE" });
      setLlmStatus(status);
      pushToast({ title: "Dashboard AI key cleared", variant: "info" });
    } catch {
      pushToast({ title: "Failed to clear AI config", variant: "error" });
    }
  }

  async function handleConnectNeon(e: React.FormEvent) {
    e.preventDefault();
    if (!neonUrl.trim()) return;
    setSavingDb(true);
    try {
      const health = await apiFetch<{
        mode: string;
        connected: boolean;
        provider: string;
        detail: string;
      }>("/api/config/database", {
        method: "POST",
        body: JSON.stringify({
          connectionString: neonUrl.trim(),
          provider: "neon",
        }),
      });
      setDbStatus(health);
      setNeonUrl("");
      pushToast({
        title: "Neon PostgreSQL Connected",
        description: health.detail,
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Neon connection failed",
        description: err instanceof Error ? err.message : "Check connection string.",
        variant: "error",
      });
    } finally {
      setSavingDb(false);
    }
  }

  async function handleRunMigration() {
    setMigratingDb(true);
    try {
      const res = await apiFetch<{ applied: boolean; detail: string }>(
        "/api/config/database/migrate",
        { method: "POST" }
      );
      pushToast({
        title: res.applied ? "Neon Schema Applied" : "Migration skipped",
        description: res.detail,
        variant: res.applied ? "success" : "warning",
      });
    } catch (err) {
      pushToast({
        title: "Migration failed",
        description: err instanceof Error ? err.message : "Check Neon connection.",
        variant: "error",
      });
    } finally {
      setMigratingDb(false);
    }
  }

  const tokenDisplay = generatedKey || "dp_live_YOUR_GENERATED_KEY";
  const chatGptDirectUrl = `${API_BASE_URL}/mcp/${tokenDisplay}`;

  const cursorClaudeConfig = `{
  "mcpServers": {
    "devpilot": {
      "transport": "streamable-http",
      "url": "${API_BASE_URL}/mcp",
      "headers": {
        "Authorization": "Bearer ${tokenDisplay}"
      }
    }
  }
}`;

  return (
    <AppShell>
      <SectionHeader
        title="Connect DevPilot with AI"
        description="Configure either option directly from this dashboard — no .env editing required (.env remains optional)."
        actions={
          <Badge variant={backendHealth?.ok ? "success" : "warning"} dot>
            {backendHealth?.ok
              ? "Backend Live (localhost:4100)"
              : "Backend Offline"}
          </Badge>
        }
      />

      {/* OPTION 1: Direct MCP Key Generator + Client Snippets */}
      <Card className="mb-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-accent">
              <PlugZap className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold">
                Option 1: Generate MCP Key &amp; Plug into ChatGPT / Cursor / Claude
              </h2>
              <p className="text-xs text-secondary">
                Recommended — No OpenAI API key needed. Your AI client calls DevPilot directly.
              </p>
            </div>
          </div>
          <Badge variant="accent" dot>
            Recommended
          </Badge>
        </div>

        {/* Direct Key Generator */}
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={keyLabel}
            onChange={(e) => setKeyLabel(e.target.value)}
            placeholder="Key label (e.g., My ChatGPT)"
            className="flex-1 rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
          />
          <Button
            type="button"
            size="sm"
            loading={generatingKey}
            onClick={handleGenerateKey}
          >
            <Plus className="h-3.5 w-3.5" />
            Generate MCP Key Now
          </Button>
        </div>

        {generatedKey && (
          <div className="rounded-xl border border-success/40 bg-success/10 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-success flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5" />
                Ready-to-Paste ChatGPT Plugin URL
              </span>
              <Button
                type="button"
                size="sm"
                onClick={() => copyText("direct-url", chatGptDirectUrl)}
              >
                {copiedId === "direct-url" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copy Full URL
              </Button>
            </div>
            <p className="break-all rounded-lg border border-border-subtle bg-background p-2.5 font-mono text-xs text-accent">
              {chatGptDirectUrl}
            </p>
            <div className="flex items-center justify-between text-[11px] text-secondary">
              <span className="truncate font-mono">Key: {generatedKey}</span>
              <button
                type="button"
                onClick={() => copyText("raw-key", generatedKey)}
                className="shrink-0 font-medium text-foreground hover:underline cursor-pointer"
              >
                Copy Key Only
              </button>
            </div>
          </div>
        )}

        {/* Client Selector Tabs */}
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5 rounded-lg border border-border-subtle bg-elevated p-1 w-fit">
            {(
              [
                { id: "chatgpt", label: "ChatGPT (Connectors)" },
                { id: "cursor", label: "Cursor IDE" },
                { id: "claude", label: "Claude Desktop" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setClientTab(t.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  clientTab === t.id
                    ? "bg-panel text-foreground shadow-xs"
                    : "text-secondary hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {clientTab === "chatgpt" ? (
            <div className="space-y-3 rounded-xl border border-border-subtle bg-secondary-bg p-4 text-xs">
              <ol className="list-decimal space-y-1.5 pl-4 text-secondary">
                <li>
                  Click <strong>Generate MCP Key Now</strong> above to get your ready-to-paste URL.
                </li>
                <li>
                  In ChatGPT → <strong>Add custom MCP server</strong>, paste this Server URL and keep Authentication on <strong>No authentication</strong>:
                </li>
              </ol>
              <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-background p-3 font-mono text-xs text-foreground">
{`Server URL: ${chatGptDirectUrl}
Authentication: No authentication`}
              </pre>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => copyText("chatgpt", chatGptDirectUrl)}
              >
                {copiedId === "chatgpt" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copy ChatGPT Server URL
              </Button>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-border-subtle bg-secondary-bg p-4 text-xs">
              <p className="text-secondary">
                Paste into{" "}
                <code className="font-mono text-foreground">
                  {clientTab === "cursor" ? ".cursor/mcp.json" : "claude_desktop_config.json"}
                </code>
                :
              </p>
              <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-background p-3 font-mono text-xs text-foreground">
                {cursorClaudeConfig}
              </pre>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => copyText("mcp-json", cursorClaudeConfig)}
              >
                {copiedId === "mcp-json" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copy mcp.json
              </Button>
            </div>
          )}
        </div>
      </Card>

      {/* OPTION 2: Direct Dashboard DevBridge MCP Connection (.env optional) */}
      <Card className="mb-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-accent">
              <Link2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold">
                Option 2: Connect DevBridge MCP Directly from Dashboard
              </h2>
              <p className="text-xs text-secondary">
                Paste your DevBridge MCP URL here to link DevPilot with your local workspace tools — no .env needed (.env remains optional fallback).
              </p>
            </div>
          </div>
          {bridgeStatus?.connected ? (
            <Badge variant="success" dot>
              Connected ({bridgeStatus.availableTools.length} tools • {bridgeStatus.source})
            </Badge>
          ) : bridgeStatus?.configured ? (
            <Badge variant="warning" dot>
              Saved ({bridgeStatus.source}) — Offline
            </Badge>
          ) : (
            <Badge variant="outline">Not Connected</Badge>
          )}
        </div>

        <form onSubmit={handleSaveBridge} className="grid gap-3 md:grid-cols-3">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-secondary">
              DevBridge MCP URL
            </label>
            <input
              type="url"
              required
              value={bridgeUrl}
              onChange={(e) => setBridgeUrl(e.target.value)}
              placeholder="https://devbridge-mcp.onrender.com/mcp/c/dbk_..."
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">
              Bearer Token (Optional)
            </label>
            <input
              type="password"
              value={bridgeToken}
              onChange={(e) => setBridgeToken(e.target.value)}
              placeholder="Leave blank if key is in URL"
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 md:col-span-3 pt-1">
            <Button type="submit" size="sm" loading={savingBridge}>
              <Save className="h-3.5 w-3.5" />
              Save &amp; Connect DevBridge
            </Button>
            {bridgeStatus?.configured && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={savingBridge}
                onClick={handleReconnectBridge}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reconnect
              </Button>
            )}
            {bridgeStatus?.source === "dashboard" && (
              <Button
                type="button"
                size="sm"
                variant="danger"
                onClick={handleClearBridge}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Disconnect
              </Button>
            )}
          </div>
        </form>

        {bridgeStatus?.configured && (
          <div className="rounded-lg border border-border-subtle bg-secondary-bg p-3 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-foreground">{bridgeStatus.url}</span>
              <span className="text-muted">Source: {bridgeStatus.source}</span>
            </div>
            {bridgeStatus.error && (
              <p className="text-warning">{bridgeStatus.error}</p>
            )}
            {bridgeStatus.availableTools.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {bridgeStatus.availableTools.slice(0, 12).map((t) => (
                  <Badge key={t} variant="outline">
                    {t}
                  </Badge>
                ))}
                {bridgeStatus.availableTools.length > 12 && (
                  <Badge variant="outline">
                    +{bridgeStatus.availableTools.length - 12} more
                  </Badge>
                )}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* OPTION 3: Direct Dashboard AI Provider Config (Free & Paid, .env optional) */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-ai/15 text-ai">
              <Server className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold">
                Option 3 (Optional): Connect AI Model (Free &amp; Paid Providers)
              </h2>
              <p className="text-xs text-secondary">
                Connect OpenRouter, Groq, Mistral, Together AI (free tiers), DeepSeek, OpenAI, Anthropic, Gemini, or any custom OpenAI-compatible URL — no .env needed.
              </p>
            </div>
          </div>
          {llmStatus?.configured ? (
            <Badge variant="success" dot>
              Connected: {llmStatus.provider} ({llmStatus.source})
            </Badge>
          ) : (
            <Badge variant="outline">Not Configured (Optional)</Badge>
          )}
        </div>

        <form onSubmit={handleSaveLlm} className="grid gap-3 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">
              Provider
            </label>
            <select
              value={provider}
              onChange={(e) => {
                const p = e.target.value as ProviderId;
                setProvider(p);
                setModel(DEFAULT_MODELS[p]);
              }}
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-xs text-foreground"
            >
              <optgroup label="Free Tier &amp; Open Providers">
                <option value="openrouter">OpenRouter (Free Models)</option>
                <option value="groq">Groq (Free Fast Tier)</option>
                <option value="mistral">Mistral AI (Free Tier)</option>
                <option value="together">Together AI (Free Models)</option>
                <option value="deepseek">DeepSeek</option>
                <option value="custom">Custom OpenAI-Compatible URL</option>
              </optgroup>
              <optgroup label="Major Providers">
                <option value="openai">OpenAI (GPT)</option>
                <option value="anthropic">Anthropic (Claude)</option>
                <option value="gemini">Google (Gemini)</option>
              </optgroup>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">
              Model
            </label>
            <input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              required
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs text-foreground"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">
              API Key
            </label>
            <input
              type="password"
              required
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Paste API key (masked in logs)"
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs text-foreground"
            />
          </div>

          {provider === "custom" && (
            <div className="md:col-span-3">
              <label className="mb-1 block text-xs font-medium text-secondary">
                Custom Chat Completions Base URL
              </label>
              <input
                type="url"
                required
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://your-endpoint.example.com/v1/chat/completions"
                className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs text-foreground"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 md:col-span-3 pt-1">
            <Button type="submit" size="sm" loading={savingLlm}>
              <Save className="h-3.5 w-3.5" />
              Save &amp; Activate
            </Button>
            {llmStatus?.configured && llmStatus.source === "dashboard" && (
              <Button
                type="button"
                size="sm"
                variant="danger"
                onClick={handleClearLlm}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Dashboard Key
              </Button>
            )}
          </div>
        </form>

        <div className="flex items-center gap-2 rounded-lg border border-border-subtle bg-secondary-bg px-3 py-2 text-xs text-secondary">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
          <span>
            Optional <code className="font-mono text-foreground">.env</code> fallback: if
            you ever prefer <code className="font-mono text-foreground">backend/.env</code>,
            <code className="font-mono text-foreground"> AI_PROVIDER</code> /{" "}
            <code className="font-mono text-foreground">AI_API_KEY</code> also work automatically.
          </span>
        </div>
      </Card>

      {/* Primary Database: Neon PostgreSQL */}
      <Card className="mt-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-success/15 text-success">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold">
                Primary Database: Neon PostgreSQL
              </h2>
              <p className="text-xs text-secondary">
                Paste your Neon connection string directly here (or set DATABASE_URL in backend/.env).
              </p>
            </div>
          </div>
          <Badge variant={dbStatus?.connected ? "success" : "warning"} dot>
            {dbStatus?.connected
              ? `Connected (${dbStatus.provider})`
              : "Local Memory Mode"}
          </Badge>
        </div>

        <form onSubmit={handleConnectNeon} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="password"
            required
            value={neonUrl}
            onChange={(e) => setNeonUrl(e.target.value)}
            placeholder="postgresql://user:password@ep-xxx.aws.neon.tech/neondb?sslmode=require"
            className="flex-1 rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
          />
          <Button type="submit" size="sm" loading={savingDb}>
            <Save className="h-3.5 w-3.5" />
            Connect Neon
          </Button>
          {dbStatus?.connected && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={migratingDb}
              onClick={handleRunMigration}
            >
              Run Schema Migration
            </Button>
          )}
        </form>
      </Card>
    </AppShell>
  );
}
