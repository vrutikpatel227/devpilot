"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, KeyRound, LogOut, Plus, Save, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { API_BASE_URL, apiFetch } from "@/lib/api";

interface McpKeyItem {
  id: string;
  label: string;
  prefix: string;
  createdAt: string;
  revokedAt?: string;
}

export default function SettingsPage() {
  const {
    theme,
    toggleTheme,
    pushToast,
    backendHealth,
    mockUser,
    logoutUser,
    deleteAccount,
  } = useDevPilot();
  const [aiProvider, setAiProvider] = useState("OpenAI / Anthropic Adapter");
  const [dbProvider, setDbProvider] = useState("Supabase PostgreSQL");
  const [devBridgeUrl, setDevBridgeUrl] = useState("http://localhost:4200/mcp");
  const [workspaceRoot, setWorkspaceRoot] = useState("C:\\devpilot-workspace");

  // MCP Key Generator State
  const [keyLabel, setKeyLabel] = useState("ChatGPT Connector");
  const [mcpKeys, setMcpKeys] = useState<McpKeyItem[]>([]);
  const [newlyGeneratedKey, setNewlyGeneratedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!backendHealth?.ok) return;
    apiFetch<{ keys: McpKeyItem[] }>("/api/mcp-keys")
      .then((res) => setMcpKeys(res.keys))
      .catch(() => {});
  }, [backendHealth?.ok]);

  async function handleGenerateKey() {
    setGenerating(true);
    try {
      const res = await apiFetch<{ rawKey: string; key: McpKeyItem }>(
        "/api/mcp-keys",
        {
          method: "POST",
          body: JSON.stringify({ label: keyLabel || "ChatGPT Connector" }),
        }
      );
      setNewlyGeneratedKey(res.rawKey);
      setMcpKeys((prev) => [res.key, ...prev]);
      pushToast({
        title: "MCP Key Generated",
        description: "Copy this key now — it is hashed on the server and won't be shown again.",
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Backend required to generate keys",
        description:
          err instanceof Error
            ? err.message
            : "Start DevPilot backend on localhost:4100.",
        variant: "error",
      });
    } finally {
      setGenerating(false);
    }
  }

  async function handleRevokeKey(id: string) {
    try {
      await apiFetch(`/api/mcp-keys/${id}?permanent=true`, {
        method: "DELETE",
      });
      setMcpKeys((prev) => prev.filter((k) => k.id !== id));
      pushToast({ title: "MCP Key Deleted from Database", variant: "warning" });
    } catch {
      pushToast({ title: "Failed to delete key", variant: "error" });
    }
  }

  function handleCopy(text: string) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    pushToast({ title: "Copied to clipboard", variant: "info" });
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    pushToast({
      title: "Preferences saved",
      description: "Environment secrets remain managed via backend .env.",
      variant: "success",
    });
  }

  const displayKey = newlyGeneratedKey || "<YOUR_GENERATED_DEVPILOT_KEY>";
  const directMcpUrl = `${API_BASE_URL}/mcp/${displayKey}`;

  return (
    <AppShell>
      <SectionHeader
        title="Settings & MCP Connection Keys"
        description="Generate a DevPilot MCP key to plug directly into ChatGPT, Claude, or Cursor without needing an OpenAI API key."
        actions={
          <Badge variant={backendHealth?.ok ? "success" : "warning"} dot>
            {backendHealth?.ok
              ? "Backend Live (localhost:4100)"
              : "Backend Offline"}
          </Badge>
        }
      />

      {/* MCP Key Generator Card */}
      <Card className="mb-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-semibold">
              DevPilot MCP Connection Keys (For ChatGPT / Claude / Cursor)
            </h2>
          </div>
          <Badge variant="accent">No OpenAI API Key Needed</Badge>
        </div>

        <p className="text-xs leading-relaxed text-secondary">
          Generate a DevPilot MCP key below and plug it into ChatGPT (via HTTPS tunnel + MCP Connector),
          Claude Desktop, or Cursor. Your AI client calls DevPilot&apos;s tools directly using this key.
        </p>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={keyLabel}
            onChange={(e) => setKeyLabel(e.target.value)}
            placeholder="Key label (e.g., My ChatGPT Connector)"
            className="flex-1 rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
          />
          <Button
            type="button"
            size="sm"
            loading={generating}
            onClick={handleGenerateKey}
          >
            <Plus className="h-3.5 w-3.5" />
            Generate MCP Key
          </Button>
        </div>

        {newlyGeneratedKey && (
          <div className="rounded-xl border border-success/40 bg-success/10 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-success">
                New MCP Key Created (Copy now — shown once)
              </span>
              <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => handleCopy(directMcpUrl)}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              Copy Full URL
            </Button>
          </div>
          <p className="break-all rounded-lg border border-border-subtle bg-background p-2.5 font-mono text-xs text-accent">
            {directMcpUrl}
          </p>
        </div>
        )}

        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Plugin Config (Direct URL or Bearer Token)
          </p>
          <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-background p-3 font-mono text-xs text-foreground">
{`ChatGPT Server URL: ${directMcpUrl}
OR Bearer Header:   Authorization: Bearer ${displayKey}`}
          </pre>
        </div>

        {mcpKeys.length > 0 && (
          <div className="space-y-2 border-t border-border-subtle pt-3">
            <p className="text-xs font-semibold text-foreground">Issued Keys</p>
            {mcpKeys.map((k) => (
              <div
                key={k.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-secondary-bg px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-medium text-foreground">{k.label}</span>
                  <span className="ml-2 font-mono text-[11px] text-muted">
                    {k.prefix}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {k.revokedAt ? (
                    <Badge variant="error">Revoked</Badge>
                  ) : (
                    <>
                      <Badge variant="success" dot>
                        Active
                      </Badge>
                      <button
                        type="button"
                        onClick={() => handleRevokeKey(k.id)}
                        aria-label={`Revoke ${k.label}`}
                        className="rounded p-1 text-muted hover:text-error cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Remaining Configuration */}
      <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Optional Internal AI Adapter</h2>
            <Badge variant="outline">Optional</Badge>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">
              Model Provider Adapter
            </label>
            <select
              value={aiProvider}
              onChange={(e) => setAiProvider(e.target.value)}
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm"
            >
              <option>OpenAI / Anthropic Adapter</option>
              <option>Google Gemini API</option>
              <option>Custom OpenAI-Compatible Endpoint</option>
            </select>
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-sm font-semibold">
            DevBridge MCP &amp; Workspace Boundaries
          </h2>
          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">
              DevBridge MCP URL
            </label>
            <input
              value={devBridgeUrl}
              onChange={(e) => setDevBridgeUrl(e.target.value)}
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">
              Authorized Workspace Root
            </label>
            <input
              value={workspaceRoot}
              onChange={(e) => setWorkspaceRoot(e.target.value)}
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs"
            />
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-sm font-semibold">
            Database &amp; Appearance
          </h2>
          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">
              Primary PostgreSQL Provider
            </label>
            <select
              value={dbProvider}
              onChange={(e) => setDbProvider(e.target.value)}
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm"
            >
              <option>Supabase PostgreSQL</option>
              <option>Neon PostgreSQL</option>
            </select>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-elevated p-3 text-xs">
            <div>
              <p className="font-medium text-foreground">Appearance Theme</p>
              <p className="text-secondary">
                Current: {theme === "dark" ? "Dark-first" : "Light mode"}
              </p>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={toggleTheme}>
              Switch to {theme === "dark" ? "Light" : "Dark"}
            </Button>
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-sm font-semibold">SafeGuard Permission Policy</h2>
          <p className="text-xs text-secondary">
            Default mode is Read-Only. Sensitive operations always require explicit approval:
          </p>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {[
              "Writing / Overwriting Files",
              "Running Terminal Commands",
              "Installing Dependencies",
              "Database Migrations",
              "Git Pushes & PRs",
              "Production Deployments",
            ].map((perm) => (
              <div
                key={perm}
                className="flex items-center justify-between rounded-lg border border-border-subtle bg-elevated px-3 py-2"
              >
                <span className="truncate">{perm}</span>
                <Badge variant="warning">Approval</Badge>
              </div>
            ))}
          </div>
          <div className="pt-2">
            <Button type="submit" size="sm">
              <Save className="h-3.5 w-3.5" />
              Save Preferences
            </Button>
          </div>
        </Card>
      </form>

      {/* Account & Danger Zone */}
      <Card className="mt-6 space-y-4 border-error/30">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Account &amp; Database Cleanup
            </h2>
            <p className="text-xs text-secondary">
              {mockUser.signedIn
                ? `Signed in as ${mockUser.name} (${mockUser.email})`
                : "Sign in to manage or delete your account."}
            </p>
          </div>
          {mockUser.signedIn && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={logoutUser}
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() =>
                  deleteAccount().catch((err) =>
                    pushToast({
                      title: "Delete account failed",
                      description: err instanceof Error ? err.message : "Try again.",
                      variant: "error",
                    })
                  )
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Account &amp; All Data
              </Button>
            </div>
          )}
        </div>
      </Card>
    </AppShell>
  );
}
