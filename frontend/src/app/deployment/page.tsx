"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ExternalLink, Rocket, Save, ShieldAlert, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { apiFetch } from "@/lib/api";
import { formatRelativeTime } from "@/lib/utils";

type HostingProvider = "Render" | "Vercel" | "Netlify" | "Railway" | "Custom";

interface DeploymentConfigStatus {
  configured: boolean;
  provider: HostingProvider;
  projectUrl: string;
  hasHook: boolean;
}

export default function DeploymentPage() {
  const { activeProject, deployments, pushToast } = useDevPilot();
  const [provider, setProvider] = useState<HostingProvider>("Render");
  const [deployHookUrl, setDeployHookUrl] = useState("");
  const [projectUrl, setProjectUrl] = useState("");
  const [config, setConfig] = useState<DeploymentConfigStatus | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [preparing, setPreparing] = useState(false);

  useEffect(() => {
    apiFetch<DeploymentConfigStatus>("/api/config/deployment")
      .then((c) => {
        setConfig(c);
        if (c.provider) setProvider(c.provider);
        if (c.projectUrl) setProjectUrl(c.projectUrl);
      })
      .catch(() => {});
  }, []);

  async function handleSaveHook(e: React.FormEvent) {
    e.preventDefault();
    if (!deployHookUrl.trim()) return;
    setSavingConfig(true);
    try {
      const res = await apiFetch<DeploymentConfigStatus>("/api/config/deployment", {
        method: "POST",
        body: JSON.stringify({
          provider,
          deployHookUrl: deployHookUrl.trim(),
          projectUrl: projectUrl.trim() || undefined,
        }),
      });
      setConfig(res);
      setDeployHookUrl("");
      pushToast({
        title: `${res.provider} Deploy Hook Saved`,
        description: "Now DevPilot can trigger real deployments after SafeGuard approval.",
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Failed to save deploy hook",
        description: err instanceof Error ? err.message : "Enter a valid HTTPS hook URL.",
        variant: "error",
      });
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleClearHook() {
    try {
      const res = await apiFetch<DeploymentConfigStatus>("/api/config/deployment", {
        method: "DELETE",
      });
      setConfig(res);
      pushToast({ title: "Deploy hook removed", variant: "info" });
    } catch {
      pushToast({ title: "Failed to remove hook", variant: "error" });
    }
  }

  async function handlePrepareDeploy() {
    setPreparing(true);
    try {
      const res = await apiFetch<{
        requiresApproval?: boolean;
        approvalId?: string;
      }>("/api/deployments/prepare", {
        method: "POST",
        body: JSON.stringify({
          projectId: activeProject.id,
          provider,
          environment: "Production",
        }),
      });
      pushToast({
        title: res.approvalId
          ? `SafeGuard Approval Created (${res.approvalId})`
          : "Deployment prepared",
        description: "Approve in /approvals to trigger the real hosting deploy hook.",
        variant: "warning",
      });
    } catch (err) {
      pushToast({
        title: "Prepare failed",
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    } finally {
      setPreparing(false);
    }
  }

  return (
    <AppShell>
      <SectionHeader
        title="Deployments"
        description={`Connect Render, Vercel, Netlify, or Railway Deploy Hooks directly here for ${activeProject.name} — zero .env required.`}
        actions={
          <Button size="sm" loading={preparing} onClick={handlePrepareDeploy}>
            <Rocket className="h-3.5 w-3.5" />
            Request Production Deploy
          </Button>
        }
      />

      {/* Direct Hosting Setup Card */}
      <Card className="mb-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Connect Hosting Provider (Render / Vercel / Netlify / Railway)
            </h2>
            <p className="text-xs text-secondary">
              Paste your Render Deploy Hook or Vercel Deploy Hook URL. When you approve a deploy in SafeGuard, DevPilot triggers it live.
            </p>
          </div>
          {config?.configured ? (
            <Badge variant="success" dot>
              Connected: {config.provider}
            </Badge>
          ) : (
            <Badge variant="outline">Hook Not Configured</Badge>
          )}
        </div>

        <form onSubmit={handleSaveHook} className="grid gap-3 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">
              Hosting Provider
            </label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as HostingProvider)}
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-xs text-foreground"
            >
              <option value="Render">Render</option>
              <option value="Vercel">Vercel</option>
              <option value="Netlify">Netlify</option>
              <option value="Railway">Railway</option>
              <option value="Custom">Custom Webhook</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">
              Deploy Hook URL
            </label>
            <input
              type="password"
              required
              value={deployHookUrl}
              onChange={(e) => setDeployHookUrl(e.target.value)}
              placeholder="https://api.render.com/deploy/srv-... or https://api.vercel.com/..."
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs text-foreground"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">
              Live App URL (Optional)
            </label>
            <input
              type="url"
              value={projectUrl}
              onChange={(e) => setProjectUrl(e.target.value)}
              placeholder="https://your-app.onrender.com"
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs text-foreground"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 md:col-span-3">
            <Button type="submit" size="sm" loading={savingConfig}>
              <Save className="h-3.5 w-3.5" />
              Save Deploy Hook
            </Button>
            {config?.configured && (
              <Button type="button" size="sm" variant="danger" onClick={handleClearHook}>
                <Trash2 className="h-3.5 w-3.5" />
                Disconnect
              </Button>
            )}
            {config?.projectUrl && (
              <a
                href={config.projectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto inline-flex items-center gap-1 text-xs text-accent hover:underline"
              >
                Open Live App
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </form>

        <div className="flex items-center gap-2 rounded-lg border border-border-subtle bg-secondary-bg px-3 py-2 text-xs text-secondary">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
          <span>
            <b>Where to get the Hook URL:</b> In <b>Render</b> → Service → Settings → Deploy Hook. In <b>Vercel</b> → Project → Settings → Git → Deploy Hooks.
          </span>
        </div>
      </Card>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/30 bg-warning/10 p-4 text-xs text-warning">
        <span className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <strong>SafeGuard Production Gate:</strong> Production deployments require explicit approval before triggering your hosting hook.
        </span>
        <Link href="/approvals" className="font-semibold underline">
          Open Approvals →
        </Link>
      </div>

      {deployments.length === 0 ? (
        <Card className="py-10 text-center text-xs text-secondary">
          No deployment requests in this session yet. Click &ldquo;Request Production Deploy&rdquo; above.
        </Card>
      ) : (
        <div className="space-y-4">
          {deployments.map((dep) => (
            <Card key={dep.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{dep.provider}</Badge>
                  <Badge variant="accent">{dep.environment}</Badge>
                </div>
                <Badge variant={dep.status === "Ready" ? "success" : dep.status === "Failed" ? "error" : "warning"} dot>
                  {dep.status}
                </Badge>
              </div>
              <p className="text-xs text-muted">{formatRelativeTime(dep.createdAt)}</p>
              <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-background p-3 font-mono text-xs leading-5 text-secondary">
                {dep.logs.join("\n")}
              </pre>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
