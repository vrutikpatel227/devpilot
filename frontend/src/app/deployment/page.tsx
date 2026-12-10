"use client";

import React from "react";
import { ExternalLink, Rocket, ShieldAlert } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { formatRelativeTime } from "@/lib/utils";

export default function DeploymentPage() {
  const { activeProject, deployments, triggerPreviewDeploy } = useDevPilot();

  const projectDeploys = deployments.filter(
    (d) => d.projectId === activeProject.id || d.projectId === "proj-shopsphere"
  );

  return (
    <AppShell>
      <SectionHeader
        title="Deployment"
        description={`Build status, environment checks, and Vercel/Render deployments for ${activeProject.name}.`}
        actions={
          <Button size="sm" onClick={triggerPreviewDeploy}>
            <Rocket className="h-3.5 w-3.5" />
            Simulate Preview Build
          </Button>
        }
      />

      <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning/10 p-4 text-xs text-warning">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <strong>Production Gate:</strong> No production deployment is executed
          in Phase 1. In Phase 2+, production deployments require explicit
          SafeGuard approval and passing CI checks.
        </span>
      </div>

      <div className="space-y-4">
        {projectDeploys.map((dep) => (
          <Card key={dep.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="outline">{dep.provider}</Badge>
                <Badge
                  variant={
                    dep.environment === "Production" ? "accent" : "default"
                  }
                >
                  {dep.environment}
                </Badge>
                <span className="font-mono text-xs text-muted">
                  {dep.branch} @ {dep.commitHash}
                </span>
              </div>
              <Badge
                variant={
                  dep.status === "Ready"
                    ? "success"
                    : dep.status === "Awaiting Approval"
                    ? "warning"
                    : "error"
                }
              >
                {dep.status}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-secondary">
              <span className="inline-flex items-center gap-1 font-mono text-accent">
                {dep.url}
                <ExternalLink className="h-3 w-3" />
              </span>
              <span>
                Duration: {dep.duration} • {formatRelativeTime(dep.createdAt)}
              </span>
            </div>

            <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-background p-3 font-mono text-xs leading-5 text-secondary">
              {dep.logs.join("\n")}
            </pre>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
