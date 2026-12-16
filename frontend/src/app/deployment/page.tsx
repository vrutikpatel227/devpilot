"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  Rocket,
  Save,
  Search,
  Server,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { apiFetch } from "@/lib/api";
import { formatRelativeTime } from "@/lib/utils";

type ProviderCategory = "All" | "Full-Stack & PaaS" | "Frontend & Edge" | "Cloud & Containers" | "Self-Hosted";

interface HostingProviderSpec {
  id: string;
  name: string;
  category: Exclude<ProviderCategory, "All">;
  summary: string;
  hookHint: string;
  placeholder: string;
}

const HOSTING_PROVIDERS: HostingProviderSpec[] = [
  {
    id: "Render",
    name: "Render",
    category: "Full-Stack & PaaS",
    summary: "Web Services, Node/Express, Next.js, Docker & Cron.",
    hookHint: "Render Dashboard -> Your Service -> Settings -> Deploy Hook -> Copy URL.",
    placeholder: "https://api.render.com/deploy/srv-xxxxx?key=xxxxx",
  },
  {
    id: "Vercel",
    name: "Vercel",
    category: "Frontend & Edge",
    summary: "Next.js, React, Serverless Functions & Edge Network.",
    hookHint: "Vercel Project -> Settings -> Git -> Deploy Hooks -> Create Hook.",
    placeholder: "https://api.vercel.com/v1/integrations/deploy/prj_xxxxx/xxxxx",
  },
  {
    id: "Netlify",
    name: "Netlify",
    category: "Frontend & Edge",
    summary: "Static sites, Next.js, Edge Functions & Forms.",
    hookHint: "Netlify Site -> Site Configuration -> Build & Deploy -> Build Hooks.",
    placeholder: "https://api.netlify.com/build_hooks/xxxxx",
  },
  {
    id: "Railway",
    name: "Railway",
    category: "Full-Stack & PaaS",
    summary: "Full-stack services, Postgres/Redis & instant containers.",
    hookHint: "Railway Service -> Settings -> Triggers / Deploy Webhook URL.",
    placeholder: "https://backboard.railway.app/webhooks/deploy/xxxxx",
  },
  {
    id: "Cloudflare Pages",
    name: "Cloudflare Pages",
    category: "Frontend & Edge",
    summary: "Global edge hosting & Cloudflare Workers.",
    hookHint: "Cloudflare Pages -> Settings -> Builds & deployments -> Deploy hooks.",
    placeholder: "https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/xxxxx",
  },
  {
    id: "Fly.io",
    name: "Fly.io",
    category: "Cloud & Containers",
    summary: "Global micro-VMs & full-stack Docker apps close to users.",
    hookHint: "Paste your Fly.io / GitHub Actions deploy trigger webhook URL.",
    placeholder: "https://api.github.com/repos/owner/repo/dispatches",
  },
  {
    id: "Heroku",
    name: "Heroku",
    category: "Full-Stack & PaaS",
    summary: "Managed dynos for Node, Python, Ruby, Go & Postgres.",
    hookHint: "Heroku App -> Deploy -> Connect GitHub or Webhook trigger URL.",
    placeholder: "https://kolkrabbi.heroku.com/apps/xxxxx/github/push",
  },
  {
    id: "AWS Amplify",
    name: "AWS Amplify",
    category: "Cloud & Containers",
    summary: "AWS full-stack web & SSR hosting with CI/CD.",
    hookHint: "AWS Amplify Console -> App Settings -> Build Settings -> Incoming Webhooks.",
    placeholder: "https://webhooks.amplify.us-east-1.amazonaws.com/prod/webhooks?id=...",
  },
  {
    id: "AWS App Runner",
    name: "AWS App Runner",
    category: "Cloud & Containers",
    summary: "Managed AWS container & API deployment.",
    hookHint: "Paste your AWS API Gateway / CodePipeline deploy trigger URL.",
    placeholder: "https://xxxxx.execute-api.us-east-1.amazonaws.com/deploy",
  },
  {
    id: "Google Cloud Run",
    name: "Google Cloud Run",
    category: "Cloud & Containers",
    summary: "Serverless containers on Google Cloud Platform.",
    hookHint: "Cloud Build -> Triggers -> Incoming Webhook URL.",
    placeholder: "https://cloudbuild.googleapis.com/v1/projects/.../triggers/...:webhook",
  },
  {
    id: "DigitalOcean App Platform",
    name: "DigitalOcean App Platform",
    category: "Cloud & Containers",
    summary: "Managed apps, APIs, static sites & databases on DO.",
    hookHint: "DigitalOcean App -> Settings -> App-Level Deploy Webhook.",
    placeholder: "https://api.digitalocean.com/v2/apps/xxxxx/deployments",
  },
  {
    id: "Azure App Service",
    name: "Azure App Service",
    category: "Cloud & Containers",
    summary: "Enterprise Microsoft Azure web apps & APIs.",
    hookHint: "Azure Portal -> Deployment Center -> Webhook / GitHub Action URL.",
    placeholder: "https://xxxxx.scm.azurewebsites.net/api/registry/webhook",
  },
  {
    id: "Koyeb",
    name: "Koyeb",
    category: "Full-Stack & PaaS",
    summary: "Global serverless platform for Docker, Node & Python.",
    hookHint: "Koyeb Service -> Settings -> Deploy Webhook URL.",
    placeholder: "https://app.koyeb.com/v1/services/xxxxx/redeploy",
  },
  {
    id: "Northflank",
    name: "Northflank",
    category: "Cloud & Containers",
    summary: "Developer platform for containers, jobs & databases.",
    hookHint: "Northflank Service -> CI/CD -> Webhook Trigger URL.",
    placeholder: "https://api.northflank.com/v1/projects/.../webhooks/...",
  },
  {
    id: "Zeabur",
    name: "Zeabur",
    category: "Full-Stack & PaaS",
    summary: "One-click service deployment with auto-detected frameworks.",
    hookHint: "Zeabur Service -> Settings -> Deploy Webhook URL.",
    placeholder: "https://api.zeabur.com/webhooks/deploy/xxxxx",
  },
  {
    id: "Coolify",
    name: "Coolify",
    category: "Self-Hosted",
    summary: "Open-source self-hosted Vercel/Render alternative on your VPS.",
    hookHint: "Coolify Resource -> Webhooks -> Manual Deploy Webhook URL.",
    placeholder: "https://coolify.yourdomain.com/api/v1/deploy?uuid=xxxxx",
  },
  {
    id: "Dokploy",
    name: "Dokploy",
    category: "Self-Hosted",
    summary: "Self-hosted Docker PaaS with automated Traefik SSL.",
    hookHint: "Dokploy Application -> General -> Webhook / Auto Deploy URL.",
    placeholder: "https://dokploy.yourdomain.com/api/deploy/xxxxx",
  },
  {
    id: "CapRover",
    name: "CapRover",
    category: "Self-Hosted",
    summary: "Lightweight self-hosted PaaS on Docker Swarm.",
    hookHint: "CapRover App -> Deployment -> App Token Webhook URL.",
    placeholder: "https://captain.yourdomain.com/api/v2/user/apps/webhooks/triggerbuild?...",
  },
  {
    id: "GitHub Pages",
    name: "GitHub Pages",
    category: "Frontend & Edge",
    summary: "Free static site hosting directly from your GitHub repo.",
    hookHint: "GitHub Repo -> Settings -> Actions / Workflow dispatch webhook URL.",
    placeholder: "https://api.github.com/repos/owner/repo/dispatches",
  },
  {
    id: "Custom Webhook",
    name: "Custom Webhook",
    category: "Self-Hosted",
    summary: "Any custom CI/CD, Jenkins, GitLab, or VPS deploy endpoint.",
    hookHint: "Paste any HTTPS POST webhook URL that triggers your production build.",
    placeholder: "https://ci.yourdomain.com/hooks/deploy",
  },
];

const CATEGORIES: ProviderCategory[] = [
  "All",
  "Full-Stack & PaaS",
  "Frontend & Edge",
  "Cloud & Containers",
  "Self-Hosted",
];

interface DeploymentConfigStatus {
  configured: boolean;
  provider: string;
  projectUrl: string;
  hasHook: boolean;
}

export default function DeploymentPage() {
  const { activeProject, deployments, pushToast } = useDevPilot();
  const [searchQuery, setSearchQuery] = useState("");
  const [category, setCategory] = useState<ProviderCategory>("All");
  const [provider, setProvider] = useState<string>("Render");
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

  const filteredProviders = HOSTING_PROVIDERS.filter((p) => {
    const matchesCategory = category === "All" || p.category === category;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.summary.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  const selectedSpec =
    HOSTING_PROVIDERS.find((p) => p.id === provider) ?? HOSTING_PROVIDERS[0];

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
        description: "Now DevPilot & all agents can trigger real deployments after SafeGuard approval.",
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
        description: `Approve in /approvals to trigger ${provider} deploy hook.`,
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
        title="Deployments &amp; Hosting"
        description={`Search and connect any hosting provider for ${activeProject.name} — zero .env required.`}
        actions={
          <Button size="sm" loading={preparing} onClick={handlePrepareDeploy}>
            <Rocket className="h-3.5 w-3.5" />
            Deploy to {provider}
          </Button>
        }
      />

      {/* Searchable Hosting Provider Directory */}
      <Card className="mb-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              1. Choose Your Hosting Provider ({HOSTING_PROVIDERS.length} Supported)
            </h2>
            <p className="text-xs text-secondary">
              Search any platform (Vercel, Render, Fly.io, AWS, Coolify, etc.) and click to configure.
            </p>
          </div>
          {config?.configured ? (
            <Badge variant="success" dot>
              Active Hook: {config.provider}
            </Badge>
          ) : (
            <Badge variant="outline">No Hook Saved Yet</Badge>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search hosting provider... (e.g. Vercel, Render, Fly.io, AWS, Coolify)"
              className="w-full rounded-lg border border-border-subtle bg-elevated py-2 pl-9 pr-3 text-xs text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                  category === cat
                    ? "bg-accent text-accent-fg font-semibold"
                    : "border border-border-subtle bg-secondary-bg text-secondary hover:text-foreground"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {filteredProviders.length === 0 ? (
          <p className="py-4 text-center text-xs text-secondary">
            No matching provider found for &ldquo;{searchQuery}&rdquo;. Try{" "}
            <button
              type="button"
              onClick={() => {
                setProvider("Custom Webhook");
                setSearchQuery("");
                setCategory("All");
              }}
              className="text-accent underline cursor-pointer"
            >
              Custom Webhook
            </button>
            .
          </p>
        ) : (
          <div className="grid max-h-[260px] gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-4">
            {filteredProviders.map((item) => {
              const isSelected = provider === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setProvider(item.id)}
                  className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "border-accent bg-accent/12"
                      : "border-border-subtle bg-secondary-bg hover:border-border-strong"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Server className="h-3.5 w-3.5 text-accent" />
                      {item.name}
                    </span>
                    {config?.configured && config.provider === item.id && (
                      <span className="h-2 w-2 rounded-full bg-success" title="Active" />
                    )}
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-secondary line-clamp-2">
                    {item.summary}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* Selected Provider Setup Form */}
      <Card className="mb-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              2. Setup {selectedSpec.name} Deploy Hook
            </h2>
            <p className="text-xs text-secondary">{selectedSpec.summary}</p>
          </div>
          <Badge variant="accent">{selectedSpec.category}</Badge>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-border-subtle bg-secondary-bg px-3 py-2 text-xs text-secondary">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
          <span>
            <b>Where to get hook:</b> {selectedSpec.hookHint}
          </span>
        </div>

        <form onSubmit={handleSaveHook} className="grid gap-3 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">
              {selectedSpec.name} Deploy Hook / Webhook URL
            </label>
            <input
              type="password"
              required
              value={deployHookUrl}
              onChange={(e) => setDeployHookUrl(e.target.value)}
              placeholder={selectedSpec.placeholder}
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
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
              placeholder="https://your-live-app.example.com"
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 md:col-span-2">
            <Button type="submit" size="sm" loading={savingConfig}>
              <Save className="h-3.5 w-3.5" />
              Save {selectedSpec.name} Hook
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
          No deployment requests in this session yet. Click &ldquo;Deploy to {provider}&rdquo; above.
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
                <Badge
                  variant={
                    dep.status === "Ready"
                      ? "success"
                      : dep.status === "Failed"
                      ? "error"
                      : "warning"
                  }
                  dot
                >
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
