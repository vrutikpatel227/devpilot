"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Rocket, ShieldAlert } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { apiFetch } from "@/lib/api";
import { formatRelativeTime } from "@/lib/utils";

export default function DeploymentPage() {
  const { activeProject, deployments, pushToast } = useDevPilot();
  const [provider, setProvider] = useState<"Render" | "Vercel">("Render");
  const [preparing, setPreparing] = useState(false);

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
        description: "Review & approve in /approvals before production release.",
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
        description={`Production deployment gate & release status for ${activeProject.name}.`}
        actions={
          <div className="flex items-center gap-2">
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as "Render" | "Vercel")}
              className="rounded-lg border border-border-subtle bg-elevated px-2.5 py-1.5 text-xs"
            >
              <option value="Render">Render</option>
              <option value="Vercel">Vercel</option>
            </select>
            <Button size="sm" loading={preparing} onClick={handlePrepareDeploy}>
              <Rocket className="h-3.5 w-3.5" />
              Request Production Deploy
            </Button>
          </div>
        }
      />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/30 bg-warning/10 p-4 text-xs text-warning">
        <span className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <strong>SafeGuard Production Gate:</strong> Production deployments require explicit approval.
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
                <Badge variant={dep.status === "Ready" ? "success" : "warning"} dot>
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
