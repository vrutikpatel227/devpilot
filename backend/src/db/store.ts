import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { env } from "../config/env";
import {
  ApprovalRecord,
  AuditLogRecord,
  McpKeyRecord,
  ProjectMemoryRecord,
  ProjectRecord,
  SpecialistAgentRecord,
  TaskRecord,
  UserRecord,
} from "../types/domain";
import { SPECIALIST_AGENTS_CATALOG } from "../agents/registry";

export class DataStore {
  private pool: Pool | null = null;
  public mode: "postgresql" | "local-memory";
  private runtimeDbUrl: string | null = null;
  private runtimeProvider: "neon" | "supabase" = env.DATABASE_PROVIDER;

  private users = new Map<string, UserRecord>();
  private projects = new Map<string, ProjectRecord>();
  private agents = new Map<string, SpecialistAgentRecord>();
  private tasks = new Map<string, TaskRecord>();
  private approvals = new Map<string, ApprovalRecord>();
  private auditLogs: AuditLogRecord[] = [];
  private memories: ProjectMemoryRecord[] = [];
  private mcpKeys = new Map<string, McpKeyRecord>();

  constructor() {
    if (env.DATABASE_URL) {
      this.pool = this.createPool(env.DATABASE_URL, env.DATABASE_PROVIDER);
      this.mode = "postgresql";
    } else {
      this.mode = "local-memory";
    }
    this.seedDefaults();
  }

  private createPool(connectionString: string, provider: "neon" | "supabase") {
    const useSsl =
      provider === "neon" ||
      connectionString.includes("neon.tech") ||
      connectionString.includes("sslmode=require");
    return new Pool({
      connectionString,
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    });
  }

  async setRuntimeDatabase(connectionString: string, provider: "neon" | "supabase" = "neon") {
    const testPool = this.createPool(connectionString, provider);
    await testPool.query("SELECT 1");
    if (this.pool) {
      await this.pool.end().catch(() => {});
    }
    this.pool = testPool;
    this.runtimeDbUrl = connectionString;
    this.runtimeProvider = provider;
    this.mode = "postgresql";
    return this.checkDatabaseHealth();
  }

  async clearRuntimeDatabase() {
    if (this.pool) {
      await this.pool.end().catch(() => {});
    }
    this.runtimeDbUrl = null;
    if (env.DATABASE_URL) {
      this.pool = this.createPool(env.DATABASE_URL, env.DATABASE_PROVIDER);
      this.mode = "postgresql";
    } else {
      this.pool = null;
      this.mode = "local-memory";
    }
    return this.checkDatabaseHealth();
  }

  async runInitialMigration(): Promise<{ applied: boolean; detail: string }> {
    if (!this.pool) {
      return {
        applied: false,
        detail: "No PostgreSQL connection configured. Connect Neon first.",
      };
    }
    const sqlPath = path.resolve(__dirname, "migrations", "001_initial_schema.sql");
    const fallbackSqlPath = path.resolve(
      process.cwd(),
      "src",
      "db",
      "migrations",
      "001_initial_schema.sql"
    );
    const targetPath = fs.existsSync(sqlPath) ? sqlPath : fallbackSqlPath;
    const sql = fs.readFileSync(targetPath, "utf8");
    await this.pool.query(sql);
    return {
      applied: true,
      detail: "Applied 001_initial_schema.sql on Neon PostgreSQL.",
    };
  }

  private seedDefaults() {
    for (const agent of SPECIALIST_AGENTS_CATALOG) {
      this.agents.set(agent.id, { ...agent });
    }

    const defaultProject: ProjectRecord = {
      id: "proj-default",
      userId: "user-local",
      name: "DevPilot Workspace",
      description: "Authorized local workspace managed through DevBridge MCP.",
      workspacePath: env.DEVPILOT_WORKSPACE_ROOT,
      repositoryUrl: "",
      branch: "devpilot/workspace",
      framework: "TypeScript / Node.js",
      databaseProvider:
        env.DATABASE_PROVIDER === "neon"
          ? "Neon PostgreSQL"
          : "Supabase PostgreSQL",
      status: "Idle",
      healthScore: 100,
      techStack: ["TypeScript", "Node.js"],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.projects.set(defaultProject.id, defaultProject);
  }

  async checkDatabaseHealth(): Promise<{
    mode: "postgresql" | "local-memory";
    connected: boolean;
    provider: string;
    detail: string;
  }> {
    if (!this.pool) {
      return {
        mode: "local-memory",
        connected: false,
        provider: this.runtimeProvider,
        detail:
          "Neon DATABASE_URL not configured yet. Running in local in-memory mode.",
      };
    }
    try {
      await this.pool.query("SELECT 1");
      return {
        mode: "postgresql",
        connected: true,
        provider: this.runtimeProvider,
        detail: this.runtimeDbUrl
          ? "Connected to Neon PostgreSQL (configured via dashboard)."
          : "Connected to primary Neon PostgreSQL database.",
      };
    } catch (err) {
      return {
        mode: "postgresql",
        connected: false,
        provider: this.runtimeProvider,
        detail: err instanceof Error ? err.message : "Database ping failed.",
      };
    }
  }

  // Users
  async findUserByEmail(email: string): Promise<UserRecord | undefined> {
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === email.toLowerCase()) return u;
    }
    return undefined;
  }

  async createUser(user: UserRecord): Promise<UserRecord> {
    this.users.set(user.id, user);
    return user;
  }

  // Projects
  async listProjects(userId?: string): Promise<ProjectRecord[]> {
    const all = Array.from(this.projects.values());
    return userId ? all.filter((p) => p.userId === userId || p.userId === "user-local") : all;
  }

  async getProject(id: string): Promise<ProjectRecord | undefined> {
    return this.projects.get(id);
  }

  async saveProject(project: ProjectRecord): Promise<ProjectRecord> {
    this.projects.set(project.id, project);
    return project;
  }

  // Agents
  async listAgents(): Promise<SpecialistAgentRecord[]> {
    return Array.from(this.agents.values());
  }

  async getAgent(id: string): Promise<SpecialistAgentRecord | undefined> {
    return this.agents.get(id);
  }

  async updateAgent(
    id: string,
    patch: Partial<SpecialistAgentRecord>
  ): Promise<SpecialistAgentRecord | undefined> {
    const existing = this.agents.get(id);
    if (!existing) return undefined;
    const updated = { ...existing, ...patch };
    this.agents.set(id, updated);
    return updated;
  }

  // Tasks
  async listTasks(projectId?: string): Promise<TaskRecord[]> {
    const all = Array.from(this.tasks.values());
    return projectId ? all.filter((t) => t.projectId === projectId) : all;
  }

  async getTask(id: string): Promise<TaskRecord | undefined> {
    return this.tasks.get(id);
  }

  async saveTask(task: TaskRecord): Promise<TaskRecord> {
    this.tasks.set(task.id, task);
    return task;
  }

  // Approvals
  async listApprovals(projectId?: string): Promise<ApprovalRecord[]> {
    const all = Array.from(this.approvals.values());
    return projectId ? all.filter((a) => a.projectId === projectId) : all;
  }

  async getApproval(id: string): Promise<ApprovalRecord | undefined> {
    return this.approvals.get(id);
  }

  async saveApproval(approval: ApprovalRecord): Promise<ApprovalRecord> {
    this.approvals.set(approval.id, approval);
    return approval;
  }

  // Audit Log
  async addAuditLog(entry: AuditLogRecord): Promise<void> {
    this.auditLogs.unshift(entry);
  }

  async listAuditLogs(projectId?: string): Promise<AuditLogRecord[]> {
    return projectId
      ? this.auditLogs.filter((l) => l.projectId === projectId)
      : this.auditLogs;
  }

  // Project Memory
  async addMemory(item: ProjectMemoryRecord): Promise<ProjectMemoryRecord> {
    this.memories.unshift(item);
    return item;
  }

  async listMemories(projectId: string): Promise<ProjectMemoryRecord[]> {
    return this.memories.filter((m) => m.projectId === projectId);
  }

  // MCP Keys
  async listMcpKeys(userId?: string): Promise<McpKeyRecord[]> {
    const all = Array.from(this.mcpKeys.values());
    return userId ? all.filter((k) => k.userId === userId) : all;
  }

  async saveMcpKey(record: McpKeyRecord): Promise<McpKeyRecord> {
    this.mcpKeys.set(record.id, record);
    return record;
  }

  async getMcpKey(id: string): Promise<McpKeyRecord | undefined> {
    return this.mcpKeys.get(id);
  }

  async findActiveMcpKeyByHash(hash: string): Promise<McpKeyRecord | undefined> {
    for (const k of this.mcpKeys.values()) {
      if (k.keyHash === hash && !k.revokedAt) return k;
    }
    return undefined;
  }
}
