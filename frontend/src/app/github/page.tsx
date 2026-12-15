"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, GitBranch, GitPullRequest, Lock, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { apiFetch } from "@/lib/api";

interface RepoItem {
  id: number;
  fullName: string;
  defaultBranch: string;
  private: boolean;
  htmlUrl: string;
}

export default function GitHubPage() {
  const { activeProject } = useDevPilot();
  const [repos, setRepos] = useState<RepoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadRepos() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ repos: RepoItem[] }>("/api/github/repos");
      setRepos(res.repos);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Configure GITHUB_TOKEN on backend to inspect repositories."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRepos();
  }, []);

  return (
    <AppShell>
      <SectionHeader
        title="GitHub"
        description={`Live GitHub integration for ${activeProject.name}.`}
        actions={
          <div className="flex items-center gap-2">
            <Badge variant="success">
              <Lock className="h-3 w-3" />
              Main Branch Protected
            </Badge>
            <Button size="sm" variant="secondary" loading={loading} onClick={loadRepos}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        }
      />

      {error && (
        <Card className="mb-5 flex items-center gap-2.5 border-warning/40 bg-warning/10 text-xs text-warning">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {repos.map((r) => (
          <Card key={r.id} className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-mono text-xs font-semibold">
                <GitBranch className="h-4 w-4 text-accent" />
                {r.fullName}
              </span>
              <Badge variant="outline">{r.private ? "Private" : "Public"}</Badge>
            </div>
            <p className="text-xs text-secondary flex items-center gap-1.5">
              <GitPullRequest className="h-3.5 w-3.5" />
              Default branch: <code className="font-mono text-foreground">{r.defaultBranch}</code>
            </p>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
