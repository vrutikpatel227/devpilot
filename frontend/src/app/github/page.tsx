"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  FileCode2,
  Folder,
  GitBranch,
  GitPullRequest,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Trash2,
  UserCheck,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { apiFetch } from "@/lib/api";

interface GitHubStatus {
  configured: boolean;
  hasToken: boolean;
  source: "dashboard" | "env" | "none";
  repoUrl: string;
  parsedRepo: { owner: string; repo: string } | null;
  user?: {
    login: string;
    name: string;
    avatarUrl?: string;
    htmlUrl?: string;
  };
}

interface AccountRepo {
  id: number;
  name: string;
  fullName: string;
  private: boolean;
  defaultBranch: string;
  htmlUrl: string;
}

interface RepoOverview {
  repository: {
    fullName: string;
    defaultBranch: string;
    private: boolean;
    htmlUrl: string;
  };
  branches: { name: string; protected: boolean }[];
  pullRequests: {
    id: number;
    title: string;
    branch: string;
    baseBranch: string;
    status: string;
    author: string;
    htmlUrl?: string;
  }[];
}

interface RepoFileItem {
  name: string;
  path: string;
  type: "file" | "dir" | string;
  size: number;
}

export default function GitHubPage() {
  const { activeProject, pushToast } = useDevPilot();
  const [status, setStatus] = useState<GitHubStatus | null>(null);
  const [repoUrl, setRepoUrl] = useState("");
  const [token, setToken] = useState("");
  const [saving, setSaving] = useState(false);

  const [accountRepos, setAccountRepos] = useState<AccountRepo[]>([]);
  const [repoSearch, setRepoSearch] = useState("");
  const [showCreateRepo, setShowCreateRepo] = useState(false);
  const [newRepoName, setNewRepoName] = useState("");
  const [newRepoDesc, setNewRepoDesc] = useState("");
  const [newRepoPrivate, setNewRepoPrivate] = useState(false);
  const [creatingRepo, setCreatingRepo] = useState(false);

  const [overview, setOverview] = useState<RepoOverview | null>(null);
  const [files, setFiles] = useState<RepoFileItem[]>([]);
  const [currentDir, setCurrentDir] = useState("");
  const [selectedFile, setSelectedFile] = useState<{ path: string; content: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quick Commit on Safe Branch
  const [commitBranch, setCommitBranch] = useState("devpilot/update");
  const [commitPath, setCommitPath] = useState("devpilot-note.md");
  const [commitMessage, setCommitMessage] = useState("Update via DevPilot AI");
  const [commitContent, setCommitContent] = useState("# Updated by DevPilot\n");
  const [committing, setCommitting] = useState(false);

  // Quick Pull Request
  const [creatingPr, setCreatingPr] = useState(false);

  async function loadAll(overrideRepoUrl?: string) {
    setLoading(true);
    setError(null);
    try {
      const st = await apiFetch<GitHubStatus>("/api/config/github");
      setStatus(st);

      if (st.hasToken) {
        apiFetch<{ repos: AccountRepo[] }>("/api/github/repos")
          .then((r) => setAccountRepos(r.repos))
          .catch(() => setAccountRepos([]));
      } else {
        setAccountRepos([]);
      }

      const targetUrl = overrideRepoUrl ?? st.repoUrl;
      if (targetUrl || st.parsedRepo) {
        const q = targetUrl ? `?repoUrl=${encodeURIComponent(targetUrl)}` : "";
        const [ov, fl] = await Promise.all([
          apiFetch<RepoOverview>(`/api/github/overview${q}`),
          apiFetch<{ files: RepoFileItem[] }>(`/api/github/files${q}`),
        ]);
        setOverview(ov);
        setFiles(fl.files);
      } else {
        setOverview(null);
        setFiles([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load GitHub repository.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleConnectGitHub(e: React.FormEvent) {
    e.preventDefault();
    if (!repoUrl.trim() && !token.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch<{ status: GitHubStatus; overview?: RepoOverview }>(
        "/api/config/github",
        {
          method: "POST",
          body: JSON.stringify({
            repoUrl: repoUrl.trim() || undefined,
            token: token.trim() || undefined,
          }),
        }
      );
      setStatus(res.status);
      if (res.overview) setOverview(res.overview);
      setToken("");
      pushToast({
        title: res.status.user
          ? `Connected as @${res.status.user.login}`
          : "GitHub Connected",
        description: res.status.repoUrl || "Account repositories loaded.",
        variant: "success",
      });
      await loadAll(res.status.repoUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to connect GitHub.";
      setError(msg);
      pushToast({ title: "GitHub connection failed", description: msg, variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function handleSelectRepo(targetUrl: string) {
    setSaving(true);
    try {
      const res = await apiFetch<{ status: GitHubStatus; overview?: RepoOverview }>(
        "/api/config/github",
        {
          method: "POST",
          body: JSON.stringify({ repoUrl: targetUrl }),
        }
      );
      setStatus(res.status);
      setCurrentDir("");
      setSelectedFile(null);
      await loadAll(targetUrl);
      pushToast({ title: "Repository Selected", description: targetUrl, variant: "success" });
    } catch (err) {
      pushToast({
        title: "Failed to open repository",
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateRepo(e: React.FormEvent) {
    e.preventDefault();
    if (!newRepoName.trim()) return;
    setCreatingRepo(true);
    try {
      const res = await apiFetch<{ repo: AccountRepo }>("/api/github/repos/create", {
        method: "POST",
        body: JSON.stringify({
          name: newRepoName.trim(),
          description: newRepoDesc.trim() || undefined,
          isPrivate: newRepoPrivate,
        }),
      });
      setShowCreateRepo(false);
      setNewRepoName("");
      setNewRepoDesc("");
      pushToast({
        title: `Created ${res.repo.fullName}`,
        description: "Repository created on your GitHub account and selected.",
        variant: "success",
      });
      await loadAll(res.repo.htmlUrl);
    } catch (err) {
      pushToast({
        title: "Create repository failed",
        description: err instanceof Error ? err.message : "Check token 'repo' permissions.",
        variant: "error",
      });
    } finally {
      setCreatingRepo(false);
    }
  }

  async function handleDisconnect() {
    try {
      const st = await apiFetch<GitHubStatus>("/api/config/github", { method: "DELETE" });
      setStatus(st);
      setAccountRepos([]);
      setOverview(null);
      setFiles([]);
      setSelectedFile(null);
      setRepoUrl("");
      pushToast({ title: "GitHub disconnected", variant: "info" });
    } catch {
      pushToast({ title: "Failed to disconnect", variant: "error" });
    }
  }

  async function openFolder(dirPath: string) {
    setCurrentDir(dirPath);
    try {
      const q = `path=${encodeURIComponent(dirPath)}${
        status?.repoUrl ? `&repoUrl=${encodeURIComponent(status.repoUrl)}` : ""
      }`;
      const fl = await apiFetch<{ files: RepoFileItem[] }>(`/api/github/files?${q}`);
      setFiles(fl.files);
    } catch (err) {
      pushToast({
        title: "Failed to open folder",
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    }
  }

  async function openFile(filePath: string) {
    try {
      const q = `path=${encodeURIComponent(filePath)}${
        status?.repoUrl ? `&repoUrl=${encodeURIComponent(status.repoUrl)}` : ""
      }`;
      const f = await apiFetch<{ path: string; content: string }>(`/api/github/file?${q}`);
      setSelectedFile(f);
      setCommitPath(f.path);
      setCommitContent(f.content);
    } catch (err) {
      pushToast({
        title: "Failed to read file",
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    }
  }

  async function handleCommit(e: React.FormEvent) {
    e.preventDefault();
    setCommitting(true);
    try {
      const res = await apiFetch<{ path: string; branch: string; commitSha: string }>(
        "/api/github/commit",
        {
          method: "POST",
          body: JSON.stringify({
            branch: commitBranch.trim(),
            path: commitPath.trim(),
            content: commitContent,
            message: commitMessage.trim(),
          }),
        }
      );
      pushToast({
        title: "Committed to GitHub",
        description: `${res.path} on branch ${res.branch} (${res.commitSha.slice(0, 7)})`,
        variant: "success",
      });
      await loadAll();
    } catch (err) {
      pushToast({
        title: "GitHub commit failed",
        description: err instanceof Error ? err.message : "Add a GitHub Token to write.",
        variant: "error",
      });
    } finally {
      setCommitting(false);
    }
  }

  async function handleCreatePr() {
    setCreatingPr(true);
    try {
      const res = await apiFetch<{ number: number; title: string; htmlUrl: string }>(
        "/api/github/pr",
        {
          method: "POST",
          body: JSON.stringify({
            title: `DevPilot updates from ${commitBranch}`,
            head: commitBranch.trim(),
          }),
        }
      );
      pushToast({
        title: `Pull Request #${res.number} Opened`,
        description: res.title,
        variant: "success",
      });
      await loadAll();
    } catch (err) {
      pushToast({
        title: "PR creation failed",
        description: err instanceof Error ? err.message : "Ensure commits exist on branch.",
        variant: "error",
      });
    } finally {
      setCreatingPr(false);
    }
  }

  const filteredRepos = accountRepos.filter((r) =>
    r.fullName.toLowerCase().includes(repoSearch.trim().toLowerCase())
  );

  return (
    <AppShell>
      <SectionHeader
        title="GitHub"
        description={`Connect your GitHub account or repository link for ${activeProject.name} — create repos, browse code, commit safely, and open PRs.`}
        actions={
          <div className="flex items-center gap-2">
            <Badge variant="success">
              <Lock className="h-3 w-3" />
              Main Branch Protected
            </Badge>
            <Button size="sm" variant="secondary" loading={loading} onClick={() => loadAll()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        }
      />

      {/* Connect GitHub Account / Repository */}
      <Card className="mb-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Connect GitHub Account or Repository (Zero .env Required)
            </h2>
            <p className="text-xs text-secondary">
              Paste your GitHub Personal Access Token (PAT) to manage all your repositories &amp; create new ones, or paste any public repository URL.
            </p>
          </div>
          {status?.user ? (
            <Badge variant="success" dot>
              <UserCheck className="h-3 w-3" />
              @{status.user.login}
            </Badge>
          ) : status?.configured ? (
            <Badge variant="success" dot>
              {status.hasToken ? "Account Connected" : "Public Read Connected"}
            </Badge>
          ) : (
            <Badge variant="outline">Not Connected</Badge>
          )}
        </div>

        <form onSubmit={handleConnectGitHub} className="grid gap-3 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">
              GitHub Personal Access Token (for full account access, create repo, commits, PRs)
            </label>
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder={status?.hasToken ? "Token saved (paste new to replace)" : "ghp_... or github_pat_..."}
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">
              Repository URL (Optional if connecting account token)
            </label>
            <input
              type="text"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder={status?.repoUrl || "https://github.com/username/my-repo"}
              className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 md:col-span-2">
            <Button type="submit" size="sm" loading={saving}>
              <Save className="h-3.5 w-3.5" />
              Save &amp; Connect GitHub
            </Button>
            {status?.hasToken && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setShowCreateRepo((v) => !v)}
              >
                <Plus className="h-3.5 w-3.5" />
                Create New Repository
              </Button>
            )}
            {status?.configured && (
              <Button type="button" size="sm" variant="danger" onClick={handleDisconnect}>
                <Trash2 className="h-3.5 w-3.5" />
                Disconnect
              </Button>
            )}
          </div>
        </form>

        <div className="rounded-xl border border-border-subtle bg-secondary-bg p-3 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-foreground">
              How to get your GitHub Token (4 Quick Steps):
            </span>
            <a
              href="https://github.com/settings/tokens/new?scopes=repo&description=DevPilot+AI"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-accent hover:underline"
            >
              Open GitHub Token Generator →
            </a>
          </div>
          <ol className="list-decimal space-y-0.5 pl-4 text-secondary">
            <li>
              Click <b>Open GitHub Token Generator</b> above (or go to GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic)).
            </li>
            <li>
              Select <b>repo</b> scope (pre-selected via the link) and choose an expiration.
            </li>
            <li>
              Click <b>Generate token</b> at the bottom and copy the <code className="font-mono text-foreground">ghp_...</code> token.
            </li>
            <li>
              Paste it above and click <b>Save &amp; Connect GitHub</b>.
            </li>
          </ol>
        </div>

        {/* Create New Repository Form */}
        {showCreateRepo && (
          <form
            onSubmit={handleCreateRepo}
            className="grid gap-3 rounded-xl border border-accent/30 bg-secondary-bg p-4 md:grid-cols-3"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-secondary">
                New Repository Name
              </label>
              <input
                required
                value={newRepoName}
                onChange={(e) => setNewRepoName(e.target.value)}
                placeholder="prod-audit-ai"
                className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-1.5 font-mono text-xs text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-secondary">
                Description (Optional)
              </label>
              <input
                value={newRepoDesc}
                onChange={(e) => setNewRepoDesc(e.target.value)}
                placeholder="Created by DevPilot AI"
                className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-1.5 text-xs text-foreground"
              />
            </div>
            <div className="flex items-end gap-3">
              <label className="flex items-center gap-2 text-xs text-secondary cursor-pointer pb-1.5">
                <input
                  type="checkbox"
                  checked={newRepoPrivate}
                  onChange={(e) => setNewRepoPrivate(e.target.checked)}
                />
                Private
              </label>
              <Button type="submit" size="sm" loading={creatingRepo}>
                Create Repo
              </Button>
            </div>
          </form>
        )}
      </Card>

      {/* Account Repositories Picker */}
      {accountRepos.length > 0 && (
        <Card className="mb-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
              Your GitHub Repositories ({accountRepos.length})
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                value={repoSearch}
                onChange={(e) => setRepoSearch(e.target.value)}
                placeholder="Search repository..."
                className="w-full rounded-lg border border-border-subtle bg-elevated py-1.5 pl-8 pr-3 text-xs text-foreground"
              />
            </div>
          </div>
          <div className="grid max-h-52 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {filteredRepos.map((r) => {
              const isSelected = status?.repoUrl === r.htmlUrl;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleSelectRepo(r.htmlUrl)}
                  className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 text-left text-xs cursor-pointer transition-colors ${
                    isSelected
                      ? "border-accent bg-accent/12 text-foreground"
                      : "border-border-subtle bg-secondary-bg text-secondary hover:border-border-strong hover:text-foreground"
                  }`}
                >
                  <span className="truncate font-mono font-medium">{r.fullName}</span>
                  <Badge variant="outline">{r.private ? "Private" : "Public"}</Badge>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {error && (
        <Card className="mb-5 flex items-center gap-2.5 border-warning/40 bg-warning/10 text-xs text-warning">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Card>
      )}

      {overview && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Repo Overview & Files */}
          <div className="space-y-4 lg:col-span-7">
            <Card className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <a
                  href={overview.repository.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 font-mono text-sm font-semibold text-accent hover:underline"
                >
                  <GitBranch className="h-4 w-4" />
                  {overview.repository.fullName}
                </a>
                <Badge variant="outline">
                  {overview.repository.private ? "Private" : "Public"} • default: {overview.repository.defaultBranch}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {overview.branches.slice(0, 6).map((b) => (
                  <Badge key={b.name} variant={b.protected ? "success" : "outline"}>
                    {b.name}
                  </Badge>
                ))}
              </div>
            </Card>

            <Card className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">
                  Repository Files {currentDir ? `(${currentDir})` : "(root)"}
                </span>
                {currentDir && (
                  <button
                    type="button"
                    onClick={() => {
                      const parts = currentDir.split("/").slice(0, -1).join("/");
                      openFolder(parts);
                    }}
                    className="text-accent hover:underline cursor-pointer"
                  >
                    ← Back
                  </button>
                )}
              </div>
              <div className="max-h-72 space-y-1 overflow-y-auto">
                {files.map((item) => (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() =>
                      item.type === "dir" ? openFolder(item.path) : openFile(item.path)
                    }
                    className="flex w-full items-center justify-between rounded-lg border border-border-subtle bg-secondary-bg px-3 py-2 text-left text-xs hover:border-border-strong cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-mono text-foreground">
                      {item.type === "dir" ? (
                        <Folder className="h-3.5 w-3.5 text-warning" />
                      ) : (
                        <FileCode2 className="h-3.5 w-3.5 text-accent" />
                      )}
                      {item.name}
                    </span>
                    <span className="text-[11px] text-muted">{item.type}</span>
                  </button>
                ))}
              </div>
            </Card>

            {selectedFile && (
              <Card className="space-y-2">
                <p className="font-mono text-xs font-semibold text-foreground">
                  {selectedFile.path}
                </p>
                <pre className="max-h-64 overflow-auto rounded-lg border border-border-subtle bg-background p-3 font-mono text-xs text-secondary">
                  {selectedFile.content}
                </pre>
              </Card>
            )}
          </div>

          {/* Commit File on Safe Branch + Open PR */}
          <div className="space-y-4 lg:col-span-5">
            <Card className="space-y-3">
              <h3 className="text-sm font-semibold text-foreground">
                Create / Update File on GitHub (Safe Branch)
              </h3>
              <form onSubmit={handleCommit} className="space-y-2.5 text-xs">
                <div>
                  <label className="mb-1 block text-secondary">Target Branch (main blocked)</label>
                  <input
                    required
                    value={commitBranch}
                    onChange={(e) => setCommitBranch(e.target.value)}
                    className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-1.5 font-mono text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-secondary">File Path</label>
                  <input
                    required
                    value={commitPath}
                    onChange={(e) => setCommitPath(e.target.value)}
                    className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-1.5 font-mono text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-secondary">Commit Message</label>
                  <input
                    required
                    value={commitMessage}
                    onChange={(e) => setCommitMessage(e.target.value)}
                    className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-1.5 text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-secondary">File Content</label>
                  <textarea
                    rows={5}
                    value={commitContent}
                    onChange={(e) => setCommitContent(e.target.value)}
                    className="w-full rounded-lg border border-border-subtle bg-elevated p-2.5 font-mono text-foreground"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" size="sm" loading={committing}>
                    <Send className="h-3.5 w-3.5" />
                    Commit to Branch
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={creatingPr}
                    onClick={handleCreatePr}
                  >
                    <GitPullRequest className="h-3.5 w-3.5" />
                    Open PR
                  </Button>
                </div>
              </form>
            </Card>

            <Card className="space-y-2">
              <div className="flex items-center gap-2">
                <GitPullRequest className="h-4 w-4 text-accent" />
                <h3 className="text-sm font-semibold text-foreground">
                  Open Pull Requests ({overview.pullRequests.length})
                </h3>
              </div>
              {overview.pullRequests.length === 0 ? (
                <p className="text-xs text-secondary">No open pull requests.</p>
              ) : (
                overview.pullRequests.map((pr) => (
                  <div
                    key={pr.id}
                    className="rounded-lg border border-border-subtle bg-secondary-bg p-2.5 text-xs"
                  >
                    <p className="font-semibold text-foreground">
                      #{pr.id} {pr.title}
                    </p>
                    <p className="font-mono text-[11px] text-secondary">
                      {pr.branch} → {pr.baseBranch}
                    </p>
                  </div>
                ))
              )}
            </Card>
          </div>
        </div>
      )}
    </AppShell>
  );
}
