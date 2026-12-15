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
  private appSettings = new Map<string, Record<string, unknown>>();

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

  private seedDefaults() {
    for (const agent of SPECIALIST_AGENTS_CATALOG) {
      this.agents.set(agent.id, { ...agent });
    }
  }

  async setRuntimeDatabase(
    connectionString: string,
    provider: "neon" | "supabase" = "neon"
  ) {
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
        detail: "Neon DATABASE_URL not configured yet. Running in local in-memory mode.",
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

  // ---------------- Users ----------------
  async findUserByEmail(email: string): Promise<UserRecord | undefined> {
    if (this.pool) {
      const { rows } = await this.pool.query(
        `SELECT id::text, email, name, password_hash AS "passwordHash", created_at::text AS "createdAt"
         FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
        [email]
      );
      return rows[0] as UserRecord | undefined;
    }
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === email.toLowerCase()) return u;
    }
    return undefined;
  }

  async findUserById(id: string): Promise<UserRecord | undefined> {
    if (this.pool) {
      const { rows } = await this.pool.query(
        `SELECT id::text, email, name, password_hash AS "passwordHash", created_at::text AS "createdAt"
         FROM users WHERE id::text = $1 LIMIT 1`,
        [id]
      );
      return rows[0] as UserRecord | undefined;
    }
    return this.users.get(id);
  }

  async createUser(user: UserRecord): Promise<UserRecord> {
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO users (id, email, name, password_hash, created_at)
         VALUES ($1::uuid, $2, $3, $4, $5::timestamptz)`,
        [user.id, user.email, user.name, user.passwordHash, user.createdAt]
      );
      return user;
    }
    this.users.set(user.id, user);
    return user;
  }

  async deleteUser(id: string): Promise<boolean> {
    if (this.pool) {
      const res = await this.pool.query(`DELETE FROM users WHERE id::text = $1`, [id]);
      return (res.rowCount ?? 0) > 0;
    }
    const existed = this.users.delete(id);
    for (const [pid, p] of this.projects.entries()) {
      if (p.userId === id) this.projects.delete(pid);
    }
    for (const [tid, t] of this.tasks.entries()) {
      if (t.userId === id) this.tasks.delete(tid);
    }
    for (const [aid, a] of this.approvals.entries()) {
      if (a.userId === id) this.approvals.delete(aid);
    }
    for (const [kid, k] of this.mcpKeys.entries()) {
      if (k.userId === id) this.mcpKeys.delete(kid);
    }
    return existed;
  }

  // ---------------- Projects ----------------
  async listProjects(userId?: string): Promise<ProjectRecord[]> {
    if (this.pool) {
      const { rows } = userId
        ? await this.pool.query(
            `SELECT id, user_id::text AS "userId", name, description, workspace_path AS "workspacePath",
                    repository_url AS "repositoryUrl", branch, framework, database_provider AS "databaseProvider",
                    status, health_score AS "healthScore", tech_stack AS "techStack",
                    created_at::text AS "createdAt", updated_at::text AS "updatedAt"
             FROM projects WHERE user_id::text = $1 ORDER BY updated_at DESC`,
            [userId]
          )
        : await this.pool.query(
            `SELECT id, user_id::text AS "userId", name, description, workspace_path AS "workspacePath",
                    repository_url AS "repositoryUrl", branch, framework, database_provider AS "databaseProvider",
                    status, health_score AS "healthScore", tech_stack AS "techStack",
                    created_at::text AS "createdAt", updated_at::text AS "updatedAt"
             FROM projects ORDER BY updated_at DESC`
          );
      return rows as ProjectRecord[];
    }
    const all = Array.from(this.projects.values());
    return userId ? all.filter((p) => p.userId === userId) : all;
  }

  async getProject(id: string): Promise<ProjectRecord | undefined> {
    if (this.pool) {
      const { rows } = await this.pool.query(
        `SELECT id, user_id::text AS "userId", name, description, workspace_path AS "workspacePath",
                repository_url AS "repositoryUrl", branch, framework, database_provider AS "databaseProvider",
                status, health_score AS "healthScore", tech_stack AS "techStack",
                created_at::text AS "createdAt", updated_at::text AS "updatedAt"
         FROM projects WHERE id = $1 LIMIT 1`,
        [id]
      );
      return rows[0] as ProjectRecord | undefined;
    }
    return this.projects.get(id);
  }

  async saveProject(project: ProjectRecord): Promise<ProjectRecord> {
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO projects (id, user_id, name, description, workspace_path, repository_url, branch, framework, database_provider, status, health_score, tech_stack, created_at, updated_at)
         VALUES ($1, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13::timestamptz, $14::timestamptz)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name, description = EXCLUDED.description, workspace_path = EXCLUDED.workspace_path,
           repository_url = EXCLUDED.repository_url, branch = EXCLUDED.branch, framework = EXCLUDED.framework,
           status = EXCLUDED.status, health_score = EXCLUDED.health_score, tech_stack = EXCLUDED.tech_stack,
           updated_at = EXCLUDED.updated_at`,
        [
          project.id,
          project.userId,
          project.name,
          project.description,
          project.workspacePath,
          project.repositoryUrl,
          project.branch,
          project.framework,
          project.databaseProvider,
          project.status,
          project.healthScore,
          JSON.stringify(project.techStack),
          project.createdAt,
          project.updatedAt,
        ]
      );
      return project;
    }
    this.projects.set(project.id, project);
    return project;
  }

  async deleteProject(id: string, userId?: string): Promise<boolean> {
    if (this.pool) {
      const res = userId
        ? await this.pool.query(
            `DELETE FROM projects WHERE id = $1 AND user_id::text = $2`,
            [id, userId]
          )
        : await this.pool.query(`DELETE FROM projects WHERE id = $1`, [id]);
      return (res.rowCount ?? 0) > 0;
    }
    const existing = this.projects.get(id);
    if (!existing || (userId && existing.userId !== userId)) return false;
    this.projects.delete(id);
    return true;
  }

  // ---------------- Agents ----------------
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

  // ---------------- Tasks ----------------
  async listTasks(projectId?: string, userId?: string): Promise<TaskRecord[]> {
    if (this.pool) {
      const conditions: string[] = [];
      const values: unknown[] = [];
      if (projectId) {
        values.push(projectId);
        conditions.push(`project_id = $${values.length}`);
      }
      if (userId) {
        values.push(userId);
        conditions.push(`user_id::text = $${values.length}`);
      }
      const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      const { rows } = await this.pool.query(
        `SELECT id, project_id AS "projectId", user_id::text AS "userId", parent_task_id AS "parentTaskId",
                title, description, user_request AS "userRequest", assigned_agent AS "assignedAgent",
                dependencies, status, approval_required AS "approvalRequired", priority,
                created_at::text AS "startTime", completed_at::text AS "completionTime",
                output, error_details AS "errorDetails"
         FROM tasks ${where} ORDER BY created_at DESC`,
        values
      );
      return rows as TaskRecord[];
    }
    let all = Array.from(this.tasks.values());
    if (projectId) all = all.filter((t) => t.projectId === projectId);
    if (userId) all = all.filter((t) => t.userId === userId);
    return all;
  }

  async getTask(id: string): Promise<TaskRecord | undefined> {
    if (this.pool) {
      const { rows } = await this.pool.query(
        `SELECT id, project_id AS "projectId", user_id::text AS "userId", parent_task_id AS "parentTaskId",
                title, description, user_request AS "userRequest", assigned_agent AS "assignedAgent",
                dependencies, status, approval_required AS "approvalRequired", priority,
                created_at::text AS "startTime", completed_at::text AS "completionTime",
                output, error_details AS "errorDetails"
         FROM tasks WHERE id = $1 LIMIT 1`,
        [id]
      );
      return rows[0] as TaskRecord | undefined;
    }
    return this.tasks.get(id);
  }

  async saveTask(task: TaskRecord): Promise<TaskRecord> {
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO tasks (id, project_id, user_id, parent_task_id, title, description, user_request, assigned_agent, dependencies, status, priority, approval_required, output, error_details, created_at, completed_at)
         VALUES ($1, $2, $3::uuid, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13, $14, $15::timestamptz, $16::timestamptz)
         ON CONFLICT (id) DO UPDATE SET
           status = EXCLUDED.status, output = EXCLUDED.output,
           error_details = EXCLUDED.error_details, completed_at = EXCLUDED.completed_at`,
        [
          task.id,
          task.projectId,
          task.userId,
          task.parentTaskId ?? null,
          task.title,
          task.description,
          task.userRequest,
          task.assignedAgent,
          JSON.stringify(task.dependencies),
          task.status,
          task.priority,
          task.approvalRequired,
          task.output ?? null,
          task.errorDetails ?? null,
          task.startTime,
          task.completionTime ?? null,
        ]
      );
      return task;
    }
    this.tasks.set(task.id, task);
    return task;
  }

  async deleteTask(id: string, userId?: string): Promise<boolean> {
    if (this.pool) {
      const res = userId
        ? await this.pool.query(
            `DELETE FROM tasks WHERE id = $1 AND user_id::text = $2`,
            [id, userId]
          )
        : await this.pool.query(`DELETE FROM tasks WHERE id = $1`, [id]);
      return (res.rowCount ?? 0) > 0;
    }
    const existing = this.tasks.get(id);
    if (!existing || (userId && existing.userId !== userId)) return false;
    this.tasks.delete(id);
    return true;
  }

  // ---------------- Approvals ----------------
  async listApprovals(projectId?: string, userId?: string): Promise<ApprovalRecord[]> {
    if (this.pool) {
      const conditions: string[] = [];
      const values: unknown[] = [];
      if (projectId) {
        values.push(projectId);
        conditions.push(`a.project_id = $${values.length}`);
      }
      if (userId) {
        values.push(userId);
        conditions.push(`a.user_id::text = $${values.length}`);
      }
      const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      const { rows } = await this.pool.query(
        `SELECT a.id, a.task_id AS "taskId", a.project_id AS "projectId", COALESCE(p.name, a.project_id) AS "projectName",
                a.user_id::text AS "userId", a.action_type AS "actionType", a.title, a.what_will_happen AS "whatWillHappen",
                a.affected_resources AS "affectedResources", a.why_required AS "whyRequired",
                a.potential_consequences AS "potentialConsequences", a.command_or_diff_preview AS "commandOrDiffPreview",
                a.requested_by_agent AS "requestedByAgent", a.status, a.consumed,
                a.pending_payload AS "pendingPayload",
                a.requested_at::text AS "requestedAt", a.approved_at::text AS "decidedAt"
         FROM approvals a LEFT JOIN projects p ON p.id = a.project_id
         ${where} ORDER BY a.requested_at DESC`,
        values
      );
      return rows as ApprovalRecord[];
    }
    let all = Array.from(this.approvals.values());
    if (projectId) all = all.filter((a) => a.projectId === projectId);
    if (userId) all = all.filter((a) => a.userId === userId);
    return all;
  }

  async getApproval(id: string): Promise<ApprovalRecord | undefined> {
    if (this.pool) {
      const { rows } = await this.pool.query(
        `SELECT a.id, a.task_id AS "taskId", a.project_id AS "projectId", COALESCE(p.name, a.project_id) AS "projectName",
                a.user_id::text AS "userId", a.action_type AS "actionType", a.title, a.what_will_happen AS "whatWillHappen",
                a.affected_resources AS "affectedResources", a.why_required AS "whyRequired",
                a.potential_consequences AS "potentialConsequences", a.command_or_diff_preview AS "commandOrDiffPreview",
                a.requested_by_agent AS "requestedByAgent", a.status, a.consumed,
                a.pending_payload AS "pendingPayload",
                a.requested_at::text AS "requestedAt", a.approved_at::text AS "decidedAt"
         FROM approvals a LEFT JOIN projects p ON p.id = a.project_id
         WHERE a.id = $1 LIMIT 1`,
        [id]
      );
      return rows[0] as ApprovalRecord | undefined;
    }
    return this.approvals.get(id);
  }

  async saveApproval(approval: ApprovalRecord): Promise<ApprovalRecord> {
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO approvals (id, task_id, project_id, user_id, action_type, title, what_will_happen, affected_resources, why_required, potential_consequences, command_or_diff_preview, requested_by_agent, status, consumed, pending_payload, requested_at, approved_at)
         VALUES ($1, $2, $3, $4::uuid, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, $13, $14, $15::jsonb, $16::timestamptz, $17::timestamptz)
         ON CONFLICT (id) DO UPDATE SET
           status = EXCLUDED.status, consumed = EXCLUDED.consumed, approved_at = EXCLUDED.approved_at`,
        [
          approval.id,
          approval.taskId,
          approval.projectId,
          approval.userId,
          approval.actionType,
          approval.title,
          approval.whatWillHappen,
          JSON.stringify(approval.affectedResources),
          approval.whyRequired,
          approval.potentialConsequences,
          approval.commandOrDiffPreview ?? null,
          approval.requestedByAgent,
          approval.status,
          Boolean(approval.consumed),
          approval.pendingPayload ? JSON.stringify(approval.pendingPayload) : null,
          approval.requestedAt,
          approval.decidedAt ?? null,
        ]
      );
      return approval;
    }
    this.approvals.set(approval.id, approval);
    return approval;
  }

  async deleteApproval(id: string, userId?: string): Promise<boolean> {
    if (this.pool) {
      const res = userId
        ? await this.pool.query(
            `DELETE FROM approvals WHERE id = $1 AND user_id::text = $2`,
            [id, userId]
          )
        : await this.pool.query(`DELETE FROM approvals WHERE id = $1`, [id]);
      return (res.rowCount ?? 0) > 0;
    }
    const existing = this.approvals.get(id);
    if (!existing || (userId && existing.userId !== userId)) return false;
    this.approvals.delete(id);
    return true;
  }

  // ---------------- Audit Log ----------------
  async addAuditLog(entry: AuditLogRecord): Promise<void> {
    if (this.pool) {
      await this.pool
        .query(
          `INSERT INTO audit_log (id, user_id, project_id, task_id, agent_name, tool_name, action_summary, input_summary, result_summary, approved_by_user, secrets_masked, status, created_at)
           VALUES ($1, NULLIF($2, 'user-local')::uuid, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::timestamptz)`,
          [
            entry.id,
            entry.userId,
            entry.projectId,
            entry.taskId ?? null,
            entry.agentName,
            entry.toolName,
            entry.actionSummary,
            entry.inputSummary,
            entry.resultSummary,
            entry.approvedByUser,
            entry.secretsMasked,
            entry.status,
            entry.timestamp,
          ]
        )
        .catch(() => {
          this.auditLogs.unshift(entry);
        });
      return;
    }
    this.auditLogs.unshift(entry);
  }

  async listAuditLogs(projectId?: string, userId?: string): Promise<AuditLogRecord[]> {
    if (this.pool) {
      const conditions: string[] = [];
      const values: unknown[] = [];
      if (projectId) {
        values.push(projectId);
        conditions.push(`a.project_id = $${values.length}`);
      }
      if (userId) {
        values.push(userId);
        conditions.push(`a.user_id::text = $${values.length}`);
      }
      const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      const { rows } = await this.pool.query(
        `SELECT a.id, COALESCE(a.user_id::text, '') AS "userId", COALESCE(a.project_id, '') AS "projectId",
                COALESCE(p.name, a.project_id, 'DevPilot') AS "projectName", a.task_id AS "taskId",
                a.agent_name AS "agentName", a.tool_name AS "toolName", a.action_summary AS "actionSummary",
                a.input_summary AS "inputSummary", a.result_summary AS "resultSummary",
                a.approved_by_user AS "approvedByUser", a.secrets_masked AS "secretsMasked",
                a.created_at::text AS "timestamp", a.status
         FROM audit_log a LEFT JOIN projects p ON p.id = a.project_id
         ${where} ORDER BY a.created_at DESC LIMIT 100`,
        values
      );
      return rows as AuditLogRecord[];
    }
    let logs = this.auditLogs;
    if (projectId) logs = logs.filter((l) => l.projectId === projectId);
    if (userId) logs = logs.filter((l) => l.userId === userId);
    return logs;
  }

  // ---------------- Project Memory ----------------
  async addMemory(item: ProjectMemoryRecord): Promise<ProjectMemoryRecord> {
    this.memories.unshift(item);
    return item;
  }

  async listMemories(projectId: string): Promise<ProjectMemoryRecord[]> {
    return this.memories.filter((m) => m.projectId === projectId);
  }

  // ---------------- MCP Keys ----------------
  async listMcpKeys(userId?: string): Promise<McpKeyRecord[]> {
    if (this.pool) {
      const { rows } = userId
        ? await this.pool.query(
            `SELECT id::text, user_id::text AS "userId", key_hash AS "keyHash",
                    created_at::text AS "createdAt", revoked_at::text AS "revokedAt"
             FROM mcp_keys WHERE user_id::text = $1 ORDER BY created_at DESC`,
            [userId]
          )
        : await this.pool.query(
            `SELECT id::text, user_id::text AS "userId", key_hash AS "keyHash",
                    created_at::text AS "createdAt", revoked_at::text AS "revokedAt"
             FROM mcp_keys ORDER BY created_at DESC`
          );
      return (rows as { id: string; userId: string; keyHash: string; createdAt: string; revokedAt?: string }[]).map(
        (r) => ({
          id: r.id,
          userId: r.userId,
          label: "MCP Key",
          prefix: `dp_live_...${r.id.slice(0, 4)}`,
          keyHash: r.keyHash,
          createdAt: r.createdAt,
          revokedAt: r.revokedAt,
        })
      );
    }
    const all = Array.from(this.mcpKeys.values());
    return userId ? all.filter((k) => k.userId === userId) : all;
  }

  async saveMcpKey(record: McpKeyRecord): Promise<McpKeyRecord> {
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO mcp_keys (id, user_id, key_hash, created_at, revoked_at)
         VALUES ($1::uuid, $2::uuid, $3, $4::timestamptz, $5::timestamptz)
         ON CONFLICT (id) DO UPDATE SET revoked_at = EXCLUDED.revoked_at`,
        [
          record.id,
          record.userId,
          record.keyHash,
          record.createdAt,
          record.revokedAt ?? null,
        ]
      );
      return record;
    }
    this.mcpKeys.set(record.id, record);
    return record;
  }

  async getMcpKey(id: string): Promise<McpKeyRecord | undefined> {
    if (this.pool) {
      const { rows } = await this.pool.query(
        `SELECT id::text, user_id::text AS "userId", key_hash AS "keyHash",
                created_at::text AS "createdAt", revoked_at::text AS "revokedAt"
         FROM mcp_keys WHERE id::text = $1 LIMIT 1`,
        [id]
      );
      const r = rows[0] as
        | { id: string; userId: string; keyHash: string; createdAt: string; revokedAt?: string }
        | undefined;
      if (!r) return undefined;
      return {
        id: r.id,
        userId: r.userId,
        label: "MCP Key",
        prefix: `dp_live_...${r.id.slice(0, 4)}`,
        keyHash: r.keyHash,
        createdAt: r.createdAt,
        revokedAt: r.revokedAt,
      };
    }
    return this.mcpKeys.get(id);
  }

  async deleteMcpKey(id: string, userId?: string): Promise<boolean> {
    if (this.pool) {
      const res = userId
        ? await this.pool.query(
            `DELETE FROM mcp_keys WHERE id::text = $1 AND user_id::text = $2`,
            [id, userId]
          )
        : await this.pool.query(`DELETE FROM mcp_keys WHERE id::text = $1`, [id]);
      return (res.rowCount ?? 0) > 0;
    }
    const existing = this.mcpKeys.get(id);
    if (!existing || (userId && existing.userId !== userId)) return false;
    this.mcpKeys.delete(id);
    return true;
  }

  async findActiveMcpKeyByHash(hash: string): Promise<McpKeyRecord | undefined> {
    if (this.pool) {
      const { rows } = await this.pool.query(
        `SELECT id::text, user_id::text AS "userId", key_hash AS "keyHash",
                created_at::text AS "createdAt", revoked_at::text AS "revokedAt"
         FROM mcp_keys WHERE key_hash = $1 AND revoked_at IS NULL LIMIT 1`,
        [hash]
      );
      const r = rows[0] as
        | { id: string; userId: string; keyHash: string; createdAt: string; revokedAt?: string }
        | undefined;
      if (!r) return undefined;
      return {
        id: r.id,
        userId: r.userId,
        label: "MCP Key",
        prefix: `dp_live_...${r.id.slice(0, 4)}`,
        keyHash: r.keyHash,
        createdAt: r.createdAt,
        revokedAt: r.revokedAt,
      };
    }
    for (const k of this.mcpKeys.values()) {
      if (k.keyHash === hash && !k.revokedAt) return k;
    }
    return undefined;
  }

  // ---------------- Runtime App Settings (Dashboard Config Persistence) ----------------
  private async ensureAppSettingsTable(): Promise<void> {
    if (!this.pool) return;
    await this.pool.query(
      `CREATE TABLE IF NOT EXISTS app_settings (
        key text PRIMARY KEY,
        value jsonb NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      )`
    );
  }

  async saveAppSetting(key: string, value: Record<string, unknown>): Promise<void> {
    this.appSettings.set(key, value);
    if (this.pool) {
      await this.ensureAppSettingsTable();
      await this.pool.query(
        `INSERT INTO app_settings (key, value, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
        [key, JSON.stringify(value)]
      );
    }
  }

  async getAppSetting<T extends Record<string, unknown>>(key: string): Promise<T | null> {
    if (this.pool) {
      try {
        await this.ensureAppSettingsTable();
        const { rows } = await this.pool.query(
          `SELECT value FROM app_settings WHERE key = $1 LIMIT 1`,
          [key]
        );
        if (rows[0]?.value) {
          return rows[0].value as T;
        }
      } catch {
        // Fall through to in-memory cache
      }
    }
    return (this.appSettings.get(key) as T | undefined) ?? null;
  }

  async deleteAppSetting(key: string): Promise<void> {
    this.appSettings.delete(key);
    if (this.pool) {
      try {
        await this.ensureAppSettingsTable();
        await this.pool.query(`DELETE FROM app_settings WHERE key = $1`, [key]);
      } catch {
        // Ignore if table doesn't exist yet
      }
    }
  }
}
