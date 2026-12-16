import { Octokit } from "@octokit/rest";
import { env } from "../config/env";
import { SafeGuard } from "../security/safeguard";

export interface GitHubConfigStatus {
  configured: boolean;
  hasToken: boolean;
  source: "dashboard" | "env" | "none";
  repoUrl: string;
  parsedRepo: { owner: string; repo: string } | null;
}

export function parseGitHubRepoUrl(
  input?: string | null
): { owner: string; repo: string } | null {
  if (!input || !input.trim()) return null;
  const cleaned = input.trim().replace(/\.git$/i, "").replace(/\/+$/, "");
  const urlMatch = cleaned.match(
    /(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s]+)/i
  );
  if (urlMatch?.[1] && urlMatch?.[2]) {
    return { owner: urlMatch[1], repo: urlMatch[2] };
  }
  const shortMatch = cleaned.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/);
  if (shortMatch?.[1] && shortMatch?.[2]) {
    return { owner: shortMatch[1], repo: shortMatch[2] };
  }
  return null;
}

export class GitHubService {
  private runtimeToken: string | null = null;
  private runtimeRepoUrl: string | null = null;

  setRuntimeConfig(config: { token?: string | null; repoUrl?: string | null }) {
    if (config.token !== undefined) {
      this.runtimeToken = config.token?.trim() || null;
    }
    if (config.repoUrl !== undefined) {
      this.runtimeRepoUrl = config.repoUrl?.trim() || null;
    }
  }

  clearRuntimeConfig() {
    this.runtimeToken = null;
    this.runtimeRepoUrl = null;
  }

  private getEffectiveToken(): string | null {
    if (this.runtimeToken) return this.runtimeToken;
    if (env.GITHUB_TOKEN && env.GITHUB_TOKEN.trim().length > 0) {
      return env.GITHUB_TOKEN.trim();
    }
    return null;
  }

  isConfigured(): boolean {
    return this.getEffectiveToken() !== null;
  }

  getStatus(): GitHubConfigStatus {
    const token = this.getEffectiveToken();
    const repoUrl = this.runtimeRepoUrl || "";
    const parsedRepo = parseGitHubRepoUrl(repoUrl);
    const source: "dashboard" | "env" | "none" =
      this.runtimeToken || this.runtimeRepoUrl
        ? "dashboard"
        : env.GITHUB_TOKEN
        ? "env"
        : "none";
    return {
      configured: Boolean(token || parsedRepo),
      hasToken: Boolean(token),
      source,
      repoUrl,
      parsedRepo,
    };
  }

  private getClient(allowPublicRead = false): Octokit {
    const token = this.getEffectiveToken();
    if (!token) {
      if (allowPublicRead) {
        return new Octokit();
      }
      throw new Error(
        "GitHub Token is required for write operations or private repos. Add it on the GitHub page (/github)."
      );
    }
    return new Octokit({ auth: token });
  }

  async getAuthenticatedUser() {
    const client = this.getClient(false);
    const { data } = await client.users.getAuthenticated();
    return {
      login: data.login,
      name: data.name ?? data.login,
      avatarUrl: data.avatar_url,
      htmlUrl: data.html_url,
    };
  }

  async listRepositories() {
    const client = this.getClient(false);
    const { data } = await client.repos.listForAuthenticatedUser({
      sort: "updated",
      per_page: 50,
    });
    return data.map((r) => ({
      id: r.id,
      name: r.name,
      fullName: r.full_name,
      private: r.private,
      defaultBranch: r.default_branch,
      htmlUrl: r.html_url,
      updatedAt: r.updated_at,
    }));
  }

  async createRepository(params: {
    name: string;
    description?: string;
    isPrivate?: boolean;
  }) {
    const client = this.getClient(false);
    const { data } = await client.repos.createForAuthenticatedUser({
      name: params.name.trim(),
      description: params.description?.trim() || "Created by DevPilot AI",
      private: Boolean(params.isPrivate),
      auto_init: true,
    });
    this.runtimeRepoUrl = data.html_url;
    return {
      id: data.id,
      name: data.name,
      fullName: data.full_name,
      private: data.private,
      defaultBranch: data.default_branch,
      htmlUrl: data.html_url,
    };
  }

  async getRepositoryOverview(owner: string, repo: string) {
    const client = this.getClient(true);
    const [repoResp, branchesResp, pullsResp] = await Promise.all([
      client.repos.get({ owner, repo }),
      client.repos.listBranches({ owner, repo, per_page: 20 }),
      client.pulls.list({ owner, repo, state: "open", per_page: 20 }),
    ]);

    let workflows: {
      id: string;
      name: string;
      branch: string;
      status: string;
      triggeredAt: string;
    }[] = [];
    try {
      const runsResp = await client.actions.listWorkflowRunsForRepo({
        owner,
        repo,
        per_page: 10,
      });
      workflows = runsResp.data.workflow_runs.map((w) => ({
        id: String(w.id),
        name: w.name ?? "Workflow",
        branch: w.head_branch ?? "",
        status:
          w.conclusion === "success"
            ? "Success"
            : w.conclusion === "failure"
            ? "Failed"
            : "In Progress",
        triggeredAt: w.created_at,
      }));
    } catch {
      workflows = [];
    }

    return {
      repository: {
        fullName: repoResp.data.full_name,
        defaultBranch: repoResp.data.default_branch,
        private: repoResp.data.private,
        htmlUrl: repoResp.data.html_url,
      },
      branches: branchesResp.data.map((b) => ({
        name: b.name,
        protected: b.protected,
      })),
      pullRequests: pullsResp.data.map((pr) => ({
        id: pr.number,
        title: pr.title,
        branch: pr.head.ref,
        baseBranch: pr.base.ref,
        status: pr.draft ? "Draft" : "Open",
        author: pr.user?.login ?? "unknown",
        updatedAt: pr.updated_at,
        htmlUrl: pr.html_url,
      })),
      workflows,
    };
  }

  async listRepoFiles(owner: string, repo: string, dirPath = "", ref?: string) {
    const client = this.getClient(true);
    const { data } = await client.repos.getContent({
      owner,
      repo,
      path: dirPath.replace(/^\/+/, ""),
      ...(ref ? { ref } : {}),
    });
    if (!Array.isArray(data)) {
      return [
        {
          name: data.name,
          path: data.path,
          type: data.type,
          size: data.size ?? 0,
        },
      ];
    }
    return data.map((item) => ({
      name: item.name,
      path: item.path,
      type: item.type,
      size: item.size ?? 0,
    }));
  }

  async getRepoFile(owner: string, repo: string, filePath: string, ref?: string) {
    const client = this.getClient(true);
    const { data } = await client.repos.getContent({
      owner,
      repo,
      path: filePath.replace(/^\/+/, ""),
      ...(ref ? { ref } : {}),
    });
    if (Array.isArray(data) || data.type !== "file") {
      throw new Error(`"${filePath}" is a directory, not a file.`);
    }
    const content = data.content
      ? Buffer.from(data.content, "base64").toString("utf8")
      : "";
    return {
      path: data.path,
      sha: data.sha,
      size: data.size,
      content,
    };
  }

  async createBranch(
    owner: string,
    repo: string,
    branchName: string,
    baseBranch?: string
  ) {
    const branchCheck = SafeGuard.validateGitBranch(branchName);
    if (!branchCheck.allowed) {
      throw new Error(branchCheck.reason);
    }
    const client = this.getClient(false);
    let base = baseBranch;
    if (!base) {
      const repoInfo = await client.repos.get({ owner, repo });
      base = repoInfo.data.default_branch;
    }
    const { data: refData } = await client.git.getRef({
      owner,
      repo,
      ref: `heads/${base}`,
    });
    const { data } = await client.git.createRef({
      owner,
      repo,
      ref: `refs/heads/${branchName}`,
      sha: refData.object.sha,
    });
    return { ref: data.ref, sha: data.object.sha, baseBranch: base };
  }

  async commitFile(params: {
    owner: string;
    repo: string;
    branch: string;
    filePath: string;
    content: string;
    message: string;
  }) {
    const branchCheck = SafeGuard.validateGitBranch(params.branch);
    if (!branchCheck.allowed) {
      throw new Error(branchCheck.reason);
    }
    const client = this.getClient(false);

    // Ensure branch exists (create from default branch if missing)
    try {
      await client.git.getRef({
        owner: params.owner,
        repo: params.repo,
        ref: `heads/${params.branch}`,
      });
    } catch {
      await this.createBranch(params.owner, params.repo, params.branch);
    }

    const cleanPath = params.filePath.replace(/^\/+/, "");
    let existingSha: string | undefined;
    try {
      const { data: existing } = await client.repos.getContent({
        owner: params.owner,
        repo: params.repo,
        path: cleanPath,
        ref: params.branch,
      });
      if (!Array.isArray(existing) && existing.type === "file") {
        existingSha = existing.sha;
      }
    } catch {
      // New file
    }

    const { data } = await client.repos.createOrUpdateFileContents({
      owner: params.owner,
      repo: params.repo,
      path: cleanPath,
      message: params.message,
      content: Buffer.from(params.content, "utf8").toString("base64"),
      branch: params.branch,
      ...(existingSha ? { sha: existingSha } : {}),
    });

    return {
      path: cleanPath,
      branch: params.branch,
      commitSha: data.commit.sha,
      htmlUrl: data.commit.html_url,
    };
  }

  async createPullRequest(params: {
    owner: string;
    repo: string;
    title: string;
    head: string;
    base?: string;
    body?: string;
  }) {
    const client = this.getClient(false);
    let base = params.base;
    if (!base) {
      const repoInfo = await client.repos.get({
        owner: params.owner,
        repo: params.repo,
      });
      base = repoInfo.data.default_branch;
    }
    const { data } = await client.pulls.create({
      owner: params.owner,
      repo: params.repo,
      title: params.title,
      head: params.head,
      base,
      body: params.body ?? "Created by DevPilot AI Orchestrator.",
    });
    return {
      number: data.number,
      title: data.title,
      htmlUrl: data.html_url,
      state: data.state,
    };
  }
}
