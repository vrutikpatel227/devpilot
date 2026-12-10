import { Octokit } from "@octokit/rest";
import { env } from "../config/env";
import { SafeGuard } from "../security/safeguard";

export class GitHubService {
  private octokit: Octokit | null;

  constructor() {
    this.octokit = env.GITHUB_TOKEN
      ? new Octokit({ auth: env.GITHUB_TOKEN })
      : null;
  }

  isConfigured(): boolean {
    return this.octokit !== null;
  }

  private ensureClient(): Octokit {
    if (!this.octokit) {
      throw new Error(
        "GITHUB_TOKEN is not configured. Set GITHUB_TOKEN in backend .env to enable GitHub operations."
      );
    }
    return this.octokit;
  }

  async listRepositories() {
    const client = this.ensureClient();
    const { data } = await client.repos.listForAuthenticatedUser({
      sort: "updated",
      per_page: 25,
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

  async getRepositoryOverview(owner: string, repo: string) {
    const client = this.ensureClient();
    const [repoResp, branchesResp, pullsResp, runsResp] = await Promise.all([
      client.repos.get({ owner, repo }),
      client.repos.listBranches({ owner, repo, per_page: 20 }),
      client.pulls.list({ owner, repo, state: "open", per_page: 20 }),
      client.actions.listWorkflowRunsForRepo({ owner, repo, per_page: 10 }),
    ]);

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
      })),
      workflows: runsResp.data.workflow_runs.map((w) => ({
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
      })),
    };
  }

  async createBranch(owner: string, repo: string, branchName: string, baseBranch = "main") {
    const branchCheck = SafeGuard.validateGitBranch(branchName);
    if (!branchCheck.allowed) {
      throw new Error(branchCheck.reason);
    }
    const client = this.ensureClient();
    const { data: refData } = await client.git.getRef({
      owner,
      repo,
      ref: `heads/${baseBranch}`,
    });
    const { data } = await client.git.createRef({
      owner,
      repo,
      ref: `refs/heads/${branchName}`,
      sha: refData.object.sha,
    });
    return { ref: data.ref, sha: data.object.sha };
  }
}
