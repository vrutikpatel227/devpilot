"use client";

import React from "react";
import {
  AlertCircle,
  CheckCircle2,
  GitBranch,
  GitPullRequest,
  Lock,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Card, SectionHeader } from "@/components/ui/primitives";
import { MOCK_BRANCHES, MOCK_PRS, MOCK_WORKFLOWS } from "@/data/mock-data";
import { useDevPilot } from "@/context/devpilot-context";
import { formatRelativeTime } from "@/lib/utils";

export default function GitHubPage() {
  const { activeProject } = useDevPilot();

  return (
    <AppShell>
      <SectionHeader
        title="GitHub"
        description={`Connected repository, branches, pull requests, and CI workflows for ${activeProject.name}.`}
        actions={
          <Badge variant="success">
            <Lock className="h-3 w-3" />
            Main Branch Protected
          </Badge>
        }
      />

      <div className="mb-6 rounded-xl border border-border-subtle bg-panel p-4 text-xs text-secondary">
        <strong className="text-foreground">Git Safety Policy:</strong> DevPilot
        always works on isolated <code className="font-mono text-accent">devpilot/task-*</code>{" "}
        branches, requires SafeGuard approval before pushing, and never merges
        pull requests automatically.
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Branches */}
        <Card className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <GitBranch className="h-4 w-4 text-accent" />
            Branches
          </h2>
          <div className="space-y-2">
            {MOCK_BRANCHES.map((b) => (
              <div
                key={b.name}
                className="flex items-center justify-between rounded-lg border border-border-subtle bg-elevated p-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-foreground">
                      {b.name}
                    </span>
                    {b.isProtected && <Badge variant="warning">Protected</Badge>}
                  </div>
                  <p className="mt-1 truncate text-secondary">{b.lastCommit}</p>
                </div>
                <span className="shrink-0 text-muted">
                  {formatRelativeTime(b.updatedAt)}
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Pull Requests */}
        <Card className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <GitPullRequest className="h-4 w-4 text-accent" />
            Pull Requests
          </h2>
          <div className="space-y-2">
            {MOCK_PRS.map((pr) => (
              <div
                key={pr.id}
                className="rounded-lg border border-border-subtle bg-elevated p-3 text-xs space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    #{pr.id} {pr.title}
                  </span>
                  <Badge variant="outline">{pr.status}</Badge>
                </div>
                <p className="font-mono text-[11px] text-secondary">
                  {pr.branch} → {pr.baseBranch} • {pr.filesChanged} files changed
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* GitHub Actions */}
      <Card className="mt-6 space-y-3">
        <h2 className="text-sm font-semibold">GitHub Actions Workflows</h2>
        <div className="space-y-2">
          {MOCK_WORKFLOWS.map((wf) => (
            <div
              key={wf.id}
              className="flex flex-col justify-between gap-2 rounded-lg border border-border-subtle bg-elevated p-3 text-xs sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex items-center gap-2">
                  {wf.status === "Success" ? (
                    <CheckCircle2 className="h-4 w-4 text-success" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-error" />
                  )}
                  <span className="font-semibold text-foreground">{wf.name}</span>
                  <Badge variant="outline" className="font-mono">
                    {wf.branch}
                  </Badge>
                </div>
                {wf.failureSummary && (
                  <p className="mt-1 text-error">{wf.failureSummary}</p>
                )}
              </div>
              <span className="text-muted">
                {wf.duration} • {formatRelativeTime(wf.triggeredAt)}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </AppShell>
  );
}
