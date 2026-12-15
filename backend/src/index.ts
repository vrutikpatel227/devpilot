import path from "node:path";
import express from "express";
import cors from "cors";
import { z } from "zod";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { env } from "./config/env";
import { DataStore } from "./db/store";
import { RunLogService } from "./services/runlog";
import { AuthService } from "./services/auth-service";
import { DevBridgeClient } from "./services/devbridge-client";
import { GitHubService } from "./services/github-service";
import { LLMAdapter } from "./services/llm-adapter";
import { ToolExecutionManager } from "./services/tool-manager";
import { DevPilotOrchestrator } from "./agents/orchestrator";
import { createDevPilotMcpServer } from "./mcp/server";
import { ProjectRecord } from "./types/domain";
import { liveBus } from "./services/event-bus";

const store = new DataStore();
const runLog = new RunLogService(store);
const authService = new AuthService(store);
const devBridge = new DevBridgeClient();
const github = new GitHubService();
const llm = new LLMAdapter();
const toolManager = new ToolExecutionManager(store, devBridge, runLog);
const orchestrator = new DevPilotOrchestrator(store, llm, runLog);

const app = express();
app.use(
  cors({
    origin: env.CORS_ORIGIN,
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));

function getAuthUser(req: express.Request) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) return null;
  const token = auth.slice("Bearer ".length).trim();
  return authService.verifyToken(token);
}

function requireAuth(
  req: express.Request,
  res: express.Response
): { sub: string; email: string; name: string } | null {
  const claims = getAuthUser(req);
  if (!claims) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return null;
  }
  return claims;
}

// Health & System Readiness
app.get("/api/health", async (_req, res) => {
  const db = await store.checkDatabaseHealth();
  res.json({
    ok: true,
    service: "devpilot-backend",
    database: db,
    devBridge: devBridge.getStatus(),
    llm: llm.getStatus(),
    githubConfigured: github.isConfigured(),
    workspaceRoot: env.DEVPILOT_WORKSPACE_ROOT,
  });
});

// Auth Endpoints
const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1),
});

app.post("/api/auth/register", async (req, res) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  try {
    const out = await authService.register(
      parsed.data.email,
      parsed.data.password,
      parsed.data.name
    );
    res.status(201).json(out);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Registration failed.";
    const status = msg.toLowerCase().includes("already exists") ? 409 : 500;
    res.status(status).json({ error: msg });
  }
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

app.post("/api/auth/login", async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  try {
    const out = await authService.login(parsed.data.email, parsed.data.password);
    res.json(out);
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : "Authentication failed.",
    });
  }
});

app.get("/api/auth/me", async (req, res) => {
  const claims = getAuthUser(req);
  if (!claims) {
    res.status(401).json({ error: "Unauthorized. Please sign in." });
    return;
  }
  const user = await store.findUserById(claims.sub);
  if (!user) {
    res.status(404).json({ error: "Account not found." });
    return;
  }
  res.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
    },
  });
});

app.delete("/api/auth/account", async (req, res) => {
  const claims = getAuthUser(req);
  if (!claims) {
    res.status(401).json({ error: "Unauthorized. Please sign in." });
    return;
  }
  const deleted = await authService.deleteAccount(claims.sub);
  if (!deleted) {
    res.status(404).json({ error: "Account not found." });
    return;
  }
  res.json({ deleted: true, userId: claims.sub });
});

// Projects
app.get("/api/projects", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const projects = await store.listProjects(claims.sub);
  res.json({ projects });
});

const CreateProjectSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional().default(""),
  workspacePath: z.string().optional(),
  repositoryUrl: z.string().optional().default(""),
  framework: z.string().optional().default("Next.js + TypeScript"),
  databaseProvider: z
    .enum(["Supabase PostgreSQL", "Neon PostgreSQL", "SQLite"])
    .optional()
    .default("Supabase PostgreSQL"),
});

app.post("/api/projects", async (req, res) => {
  const claims = getAuthUser(req);
  if (!claims) {
    res.status(401).json({ error: "Please sign in to create a project." });
    return;
  }
  const parsed = CreateProjectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const now = new Date().toISOString();
  const project: ProjectRecord = {
    id: `proj-${Date.now().toString(36)}`,
    userId: claims.sub,
    name: parsed.data.name,
    description: parsed.data.description,
    workspacePath:
      parsed.data.workspacePath ||
      `${env.DEVPILOT_WORKSPACE_ROOT}\\${parsed.data.name
        .toLowerCase()
        .replace(/\s+/g, "-")}`,
    repositoryUrl: parsed.data.repositoryUrl,
    branch: "devpilot/init",
    framework: parsed.data.framework,
    databaseProvider: parsed.data.databaseProvider,
    status: "Idle",
    healthScore: 100,
    techStack: [parsed.data.framework],
    createdAt: now,
    updatedAt: now,
  };
  await store.saveProject(project);
  liveBus.emit("project_update", project);
  res.status(201).json({ project });
});

app.delete("/api/projects/:id", async (req, res) => {
  const claims = getAuthUser(req);
  const deleted = await store.deleteProject(req.params.id, claims?.sub);
  if (!deleted) {
    res.status(404).json({ error: "Project not found." });
    return;
  }
  res.json({ deleted: true, id: req.params.id });
});

// Agents
app.get("/api/agents", async (_req, res) => {
  const agents = await store.listAgents();
  res.json({ agents });
});

app.patch("/api/agents/:id", async (req, res) => {
  const parsed = z.object({ enabled: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const updated = await store.updateAgent(req.params.id, {
    enabled: parsed.data.enabled,
    status: parsed.data.enabled ? "Idle" : "Disabled",
  });
  if (!updated) {
    res.status(404).json({ error: "Agent not found" });
    return;
  }
  res.json({ agent: updated });
});

// Tasks & Orchestrator Plan
app.get("/api/tasks", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const projectId =
    typeof req.query.projectId === "string" ? req.query.projectId : undefined;
  const tasks = await store.listTasks(projectId, claims.sub);
  res.json({ tasks });
});

app.delete("/api/tasks/:id", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const deleted = await store.deleteTask(req.params.id, claims.sub);
  if (!deleted) {
    res.status(404).json({ error: "Task not found." });
    return;
  }
  res.json({ deleted: true, id: req.params.id });
});

app.post("/api/orchestrator/plan", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const parsed = z
    .object({
      projectId: z.string().default("proj-default"),
      request: z.string().min(2),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const plan = await orchestrator.createPlan({
    userId: claims.sub,
    projectId: parsed.data.projectId,
    request: parsed.data.request,
  });
  res.status(201).json(plan);
});

// SafeGuard Approvals
app.get("/api/approvals", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const projectId =
    typeof req.query.projectId === "string" ? req.query.projectId : undefined;
  const approvals = await store.listApprovals(projectId, claims.sub);
  res.json({ approvals });
});

app.delete("/api/approvals/:id", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const deleted = await store.deleteApproval(req.params.id, claims.sub);
  if (!deleted) {
    res.status(404).json({ error: "Approval not found." });
    return;
  }
  res.json({ deleted: true, id: req.params.id });
});

app.post("/api/approvals/:id/decide", async (req, res) => {
  const parsed = z
    .object({ decision: z.enum(["Approved", "Rejected"]) })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const existing = await store.getApproval(req.params.id);
  if (!existing) {
    res.status(404).json({ error: "Approval not found" });
    return;
  }
  const updated = {
    ...existing,
    status: parsed.data.decision,
    decidedAt: new Date().toISOString(),
  };
  await store.saveApproval(updated);
  liveBus.emit("approval_update", updated);

  await runLog.record({
    userId: existing.userId,
    projectId: existing.projectId,
    projectName: existing.projectName,
    taskId: existing.taskId,
    agentName: "SafeGuard Agent",
    toolName:
      parsed.data.decision === "Approved"
        ? "devpilot_approve_action"
        : "devpilot_reject_action",
    actionSummary: `${parsed.data.decision}: ${existing.title}`,
    inputSummary: `approvalId=${existing.id}`,
    resultSummary: `Decision recorded by user`,
    approvedByUser: parsed.data.decision === "Approved",
    status: parsed.data.decision === "Approved" ? "Success" : "Blocked",
  });

  // Immediately execute pending DevBridge tool upon approval in dashboard!
  let executionResult: { ok: boolean; result?: unknown; error?: string } | null = null;
  if (parsed.data.decision === "Approved" && existing.pendingPayload) {
    const p = existing.pendingPayload;
    executionResult = await toolManager.executeDevBridgeTool({
      userId: existing.userId,
      projectId: existing.projectId,
      taskId: existing.taskId,
      agentName: existing.requestedByAgent,
      toolName: p.toolName,
      category: p.category,
      args: p.args,
      targetPath: p.targetPath,
      command: p.command,
      approvalId: existing.id,
    });
    const linkedTask = await store.getTask(existing.taskId);
    if (linkedTask) {
      const nextTask = {
        ...linkedTask,
        status: (executionResult.ok ? "Completed" : "Failed") as "Completed" | "Failed",
        completionTime: new Date().toISOString(),
        output: executionResult.ok ? "Executed via DevBridge after approval." : undefined,
        errorDetails: executionResult.ok ? undefined : executionResult.error,
      };
      await store.saveTask(nextTask);
      liveBus.emit("task_update", nextTask);
    }
  } else if (parsed.data.decision === "Rejected") {
    const linkedTask = await store.getTask(existing.taskId);
    if (linkedTask) {
      const nextTask = {
        ...linkedTask,
        status: "Cancelled" as const,
        completionTime: new Date().toISOString(),
      };
      await store.saveTask(nextTask);
      liveBus.emit("task_update", nextTask);
    }
  }

  res.json({ approval: updated, executionResult });
});

// Audit Log & DevBridge
app.get("/api/audit-logs", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const projectId =
    typeof req.query.projectId === "string" ? req.query.projectId : undefined;
  const logs = await runLog.list(projectId);
  res.json({ logs });
});

app.get("/api/devbridge/status", async (_req, res) => {
  res.json(devBridge.getStatus());
});

app.post("/api/devbridge/connect", async (_req, res) => {
  const status = await devBridge.connect();
  res.json(status);
});

// Real-time Server-Sent Events (SSE) stream for live Dashboard updates
app.get("/api/events", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  res.write(
    `data: ${JSON.stringify({
      type: "snapshot",
      payload: liveBus.getLiveSnapshot(),
      timestamp: new Date().toISOString(),
    })}\n\n`
  );

  liveBus.addClient(res);
  const keepAlive = setInterval(() => {
    res.write(": ping\n\n");
  }, 25000);
  req.on("close", () => clearInterval(keepAlive));
});

app.get("/api/agents/live", (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  res.json(liveBus.getLiveSnapshot());
});

// Real Workspace Files via DevBridge MCP
app.get("/api/workspace/files", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const projectId =
    typeof req.query.projectId === "string" ? req.query.projectId : "proj-default";
  const dirPath =
    typeof req.query.path === "string" ? req.query.path : ".";

  const project = await store.getProject(projectId);
  const fullPath =
    project && !path.isAbsolute(dirPath)
      ? path.join(project.workspacePath, dirPath === "." ? "" : dirPath)
      : dirPath;

  const result = await toolManager.executeDevBridgeTool({
    userId: claims.sub,
    projectId,
    agentName: "File and Workspace Agent",
    toolName: "list_files",
    category: "read_file",
    args: { path: fullPath },
    targetPath: fullPath,
  });
  if (!result.ok) {
    res.status(503).json({ ok: false, error: result.error });
    return;
  }
  res.json({ ok: true, path: fullPath, result: result.result });
});

app.get("/api/workspace/file", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const projectId =
    typeof req.query.projectId === "string" ? req.query.projectId : "proj-default";
  const filePath =
    typeof req.query.path === "string" ? req.query.path : "";
  if (!filePath) {
    res.status(400).json({ error: "path query parameter is required." });
    return;
  }

  const project = await store.getProject(projectId);
  const fullPath =
    project && !path.isAbsolute(filePath)
      ? path.join(project.workspacePath, filePath)
      : filePath;

  const result = await toolManager.executeDevBridgeTool({
    userId: claims.sub,
    projectId,
    agentName: "File and Workspace Agent",
    toolName: "read_file",
    category: "read_file",
    args: { path: fullPath },
    targetPath: fullPath,
  });
  if (!result.ok) {
    res.status(503).json({ ok: false, error: result.error });
    return;
  }
  res.json({ ok: true, path: fullPath, result: result.result });
});

// Real Terminal Execution via SafeGuard + DevBridge MCP
app.post("/api/terminal/run", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const parsed = z
    .object({
      projectId: z.string().default("proj-default"),
      command: z.string().min(1),
      approvalId: z.string().optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const result = await toolManager.executeDevBridgeTool({
    userId: claims.sub,
    projectId: parsed.data.projectId,
    agentName: "Terminal and Command Agent",
    toolName: "run_command",
    category: "run_command",
    args: { command: parsed.data.command },
    command: parsed.data.command,
    approvalId: parsed.data.approvalId,
  });
  res.json(result);
});

// Live Testing, Debugging & Deployment Endpoints
app.post("/api/testing/run", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const parsed = z
    .object({
      projectId: z.string().default("proj-default"),
      command: z.string().default("pnpm test"),
      approvalId: z.string().optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const result = await toolManager.executeDevBridgeTool({
    userId: claims.sub,
    projectId: parsed.data.projectId,
    agentName: "Testing and QA Agent",
    toolName: "run_command",
    category: "run_command",
    args: { command: parsed.data.command },
    command: parsed.data.command,
    approvalId: parsed.data.approvalId,
  });
  liveBus.emit("test_update", {
    id: `TST-${Date.now().toString(36).toUpperCase()}`,
    projectId: parsed.data.projectId,
    name: parsed.data.command,
    framework: "Vitest",
    status: result.requiresApproval ? "Running" : result.ok ? "Passed" : "Failed",
    output: result.ok ? result.result : result.error,
    lastRun: new Date().toISOString(),
  });
  res.json(result);
});

app.post("/api/debugging/explain", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const parsed = z
    .object({
      projectId: z.string().default("proj-default"),
      errorMessage: z.string().min(2),
      filePath: z.string().optional(),
      language: z.enum(["en", "hinglish"]).default("en"),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const base = orchestrator.explainError({
    errorMessage: parsed.data.errorMessage,
    language: parsed.data.language,
  });
  const llmRes = await llm.complete(
    "You are DevPilot Debugger Agent. Explain WHY the error occurred and propose a concise fix.",
    parsed.data.errorMessage
  );
  const report = {
    id: `ERR-${Date.now().toString(36).toUpperCase()}`,
    projectId: parsed.data.projectId,
    taskId: "TSK-DEBUG",
    filePath: parsed.data.filePath ?? "runtime",
    line: 1,
    title: parsed.data.errorMessage.slice(0, 80),
    message: parsed.data.errorMessage,
    severity: "High",
    explanationEn: llmRes.usedExternalModel ? llmRes.text : base.why,
    explanationHinglish: base.why,
    consequences: base.consequences,
    suggestedFix: base.suggestedFix,
    status: "Fix Proposed",
  };
  liveBus.setAgentActivity({
    agentId: "agent-debugger",
    agentName: "Debugger Agent",
    role: "Root Cause Investigation",
    status: "Completed",
    currentTask: `Diagnosed: ${parsed.data.errorMessage.slice(0, 60)}`,
    projectId: parsed.data.projectId,
    startedAt: new Date().toISOString(),
    outputSummary: report.suggestedFix,
  });
  liveBus.emit("debug_update", report);
  res.json({ report, usedExternalLLM: llmRes.usedExternalModel });
});

app.post("/api/deployments/prepare", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const parsed = z
    .object({
      projectId: z.string().default("proj-default"),
      provider: z.enum(["Vercel", "Render"]).default("Render"),
      environment: z.enum(["Preview", "Production"]).default("Production"),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const result = await toolManager.executeDevBridgeTool({
    userId: claims.sub,
    projectId: parsed.data.projectId,
    agentName: "Deployment and DevOps Agent",
    toolName: "deploy_production",
    category: "deploy_production",
    args: {
      provider: parsed.data.provider,
      environment: parsed.data.environment,
    },
  });
  liveBus.emit("deployment_update", {
    id: `DEP-${Date.now().toString(36).toUpperCase()}`,
    projectId: parsed.data.projectId,
    provider: parsed.data.provider,
    environment: parsed.data.environment,
    status: result.requiresApproval ? "Awaiting Approval" : "Ready",
    createdAt: new Date().toISOString(),
    logs: [
      `[Deployment Agent] Prepared ${parsed.data.environment} release for ${parsed.data.provider}.`,
      result.requiresApproval
        ? `[SafeGuard] Waiting for explicit approval (${result.approvalId}).`
        : "[SafeGuard] Approved.",
    ],
  });
  res.json(result);
});

// GitHub Read-Only Overview
app.get("/api/github/repos", async (_req, res) => {
  if (!github.isConfigured()) {
    res.status(503).json({
      error: "GITHUB_TOKEN is not configured in backend .env.",
    });
    return;
  }
  try {
    const repos = await github.listRepositories();
    res.json({ repos });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : "GitHub request failed.",
    });
  }
});

// MCP Connection Keys (for ChatGPT / Claude / Cursor)
app.get("/api/mcp-keys", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const keys = await authService.listMcpKeys(claims.sub);
  res.json({ keys });
});

app.post("/api/mcp-keys", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const parsed = z
    .object({ label: z.string().min(1).max(60).default("ChatGPT Connector") })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const userId = claims.sub;
  const created = await authService.generateMcpKey(userId, parsed.data.label);
  await runLog.record({
    userId,
    projectId: "proj-default",
    projectName: "DevPilot System",
    agentName: "SafeGuard Agent",
    toolName: "devpilot_generate_mcp_key",
    actionSummary: `Generated MCP connection key "${created.key.label}"`,
    inputSummary: `prefix=${created.key.prefix}`,
    resultSummary: "Key hash stored in mcp_keys",
    approvedByUser: true,
    status: "Success",
  });
  res.status(201).json(created);
});

app.delete("/api/mcp-keys/:id", async (req, res) => {
  const claims = getAuthUser(req);
  if (req.query.permanent === "true") {
    const deleted = await store.deleteMcpKey(req.params.id, claims?.sub);
    if (!deleted) {
      res.status(404).json({ error: "MCP key not found." });
      return;
    }
    res.json({ deleted: true, id: req.params.id });
    return;
  }
  const revoked = await authService.revokeMcpKey(req.params.id);
  if (!revoked) {
    res.status(404).json({ error: "MCP key not found." });
    return;
  }
  res.json({ key: revoked });
});

// Optional Dashboard LLM Configuration (.env remains optional)
app.get("/api/config/llm", (_req, res) => {
  res.json(llm.getStatus());
});

app.post("/api/config/llm", async (req, res) => {
  const parsed = z
    .object({
      provider: z.enum([
        "openai",
        "openrouter",
        "groq",
        "mistral",
        "together",
        "deepseek",
        "custom",
        "anthropic",
        "gemini",
      ]),
      model: z.string().optional(),
      apiKey: z.string().min(6),
      baseUrl: z.string().url().optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  llm.setRuntimeConfig(parsed.data);
  const activeLlm = llm.getStatus();
  await store.saveAppSetting("llm_config", {
    provider: activeLlm.provider,
    model: activeLlm.model,
    apiKey: parsed.data.apiKey,
    baseUrl: parsed.data.baseUrl ?? null,
  });
  await runLog.record({
    userId: "user-local",
    projectId: "proj-default",
    projectName: "DevPilot System",
    agentName: "SafeGuard Agent",
    toolName: "devpilot_configure_llm",
    actionSummary: `Configured ${activeLlm.provider} (${activeLlm.model}) from dashboard`,
    inputSummary: `provider=${activeLlm.provider}, apiKey=[REDACTED]`,
    resultSummary: "Runtime AI adapter active",
    approvedByUser: true,
    status: "Success",
  });
  res.json(activeLlm);
});

app.delete("/api/config/llm", async (_req, res) => {
  llm.clearRuntimeConfig();
  await store.deleteAppSetting("llm_config");
  res.json(llm.getStatus());
});

// Optional Dashboard DevBridge MCP Configuration (.env remains optional)
app.get("/api/config/devbridge", (_req, res) => {
  res.json(devBridge.getStatus());
});

app.post("/api/config/devbridge", async (req, res) => {
  const parsed = z
    .object({
      url: z.string().url(),
      token: z.string().optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const status = await devBridge.setRuntimeConfig(
    parsed.data.url,
    parsed.data.token
  );
  await store.saveAppSetting("devbridge_config", {
    url: parsed.data.url.trim(),
    token: parsed.data.token?.trim() || null,
  });

  await runLog.record({
    userId: "user-local",
    projectId: "proj-default",
    projectName: "DevPilot System",
    agentName: "DevBridge Client",
    toolName: "devpilot_connect_devbridge",
    actionSummary: `Configured DevBridge MCP from dashboard (${status.url})`,
    inputSummary: "url=[MASKED]",
    resultSummary: status.connected
      ? `Connected (${status.availableTools.length} tools)`
      : status.error || "Connection pending",
    approvedByUser: true,
    status: status.connected ? "Success" : "Blocked",
  });

  liveBus.emit("devbridge_updated", status);
  res.json(status);
});

app.delete("/api/config/devbridge", async (_req, res) => {
  await store.deleteAppSetting("devbridge_config");
  const status = await devBridge.clearRuntimeConfig();
  liveBus.emit("devbridge_updated", status);
  res.json(status);
});

// Optional Dashboard Neon PostgreSQL Configuration (.env remains optional)
app.get("/api/config/database", async (_req, res) => {
  const health = await store.checkDatabaseHealth();
  res.json(health);
});

app.post("/api/config/database", async (req, res) => {
  const parsed = z
    .object({
      connectionString: z.string().min(10),
      provider: z.enum(["neon", "supabase"]).default("neon"),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  try {
    const health = await store.setRuntimeDatabase(
      parsed.data.connectionString,
      parsed.data.provider
    );
    await runLog.record({
      userId: "user-local",
      projectId: "proj-default",
      projectName: "DevPilot System",
      agentName: "Database Agent",
      toolName: "devpilot_connect_database",
      actionSummary: `Connected ${parsed.data.provider} PostgreSQL from dashboard`,
      inputSummary: "connectionString=[REDACTED]",
      resultSummary: health.detail,
      approvedByUser: true,
      status: "Success",
    });
    res.json(health);
  } catch (err) {
    res.status(400).json({
      error:
        err instanceof Error
          ? `Neon connection failed: ${err.message}`
          : "Database connection failed.",
    });
  }
});

app.post("/api/config/database/migrate", async (_req, res) => {
  try {
    const out = await store.runInitialMigration();
    if (!out.applied) {
      res.status(400).json(out);
      return;
    }
    res.json(out);
  } catch (err) {
    res.status(500).json({
      applied: false,
      detail: err instanceof Error ? err.message : "Migration failed.",
    });
  }
});

app.delete("/api/config/database", async (_req, res) => {
  const health = await store.clearRuntimeDatabase();
  res.json(health);
});

async function handleMcpRequest(req: express.Request, res: express.Response) {
  const pathKey =
    typeof req.params.mcpKey === "string" ? req.params.mcpKey : undefined;
  const authHeader = pathKey
    ? `Bearer ${pathKey}`
    : req.headers.authorization;

  const authCheck = await authService.verifyMcpBearer(authHeader);
  if (!authCheck.authorized) {
    res.status(401).json({
      error:
        "Unauthorized: Missing or invalid DevPilot MCP key. Generate a key in DevPilot Connect/Settings and pass Authorization: Bearer <key> or /mcp/<key>.",
    });
    return;
  }

  try {
    const server = createDevPilotMcpServer({
      store,
      orchestrator,
      toolManager,
      github,
      runLog,
      mcpUserId: authCheck.userId ?? undefined,
    });
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    res.on("close", () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "MCP transport error",
      });
    }
  }
}

app.get("/api/github/overview", async (req, res) => {
  if (!github.isConfigured()) {
    res.status(503).json({
      error: "GITHUB_TOKEN is not configured in backend environment.",
    });
    return;
  }
  const owner = typeof req.query.owner === "string" ? req.query.owner : "";
  const repo = typeof req.query.repo === "string" ? req.query.repo : "";
  if (!owner || !repo) {
    res.status(400).json({ error: "owner and repo query parameters are required." });
    return;
  }
  try {
    const overview = await github.getRepositoryOverview(owner, repo);
    res.json(overview);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : "GitHub overview failed.",
    });
  }
});

// Streamable HTTP MCP Endpoint (Protected by DevPilot MCP Key via Header or /mcp/:mcpKey)
app.post("/mcp", handleMcpRequest);
app.post("/mcp/:mcpKey", handleMcpRequest);

if (require.main === module) {
  store
    .runInitialMigration()
    .then(async (m) => {
      console.log(`Startup migration: ${m.detail}`);

      const savedLlm = await store.getAppSetting<{
        provider:
          | "openai"
          | "openrouter"
          | "groq"
          | "mistral"
          | "together"
          | "deepseek"
          | "custom"
          | "anthropic"
          | "gemini";
        model: string;
        apiKey: string;
        baseUrl?: string | null;
      }>("llm_config");
      if (savedLlm?.apiKey && savedLlm?.provider && savedLlm?.model) {
        llm.setRuntimeConfig({
          provider: savedLlm.provider,
          model: savedLlm.model,
          apiKey: savedLlm.apiKey,
          baseUrl: savedLlm.baseUrl ?? undefined,
        });
      }

      const savedBridge = await store.getAppSetting<{
        url: string;
        token?: string | null;
      }>("devbridge_config");
      if (savedBridge?.url) {
        const s = await devBridge.setRuntimeConfig(
          savedBridge.url,
          savedBridge.token ?? undefined
        );
        console.log(
          `DevBridge dashboard config connect: connected=${s.connected} tools=${s.availableTools.length}`
        );
      } else if (env.DEVBRIDGE_MCP_URL) {
        const s = await devBridge.connect();
        console.log(
          `DevBridge env connect: connected=${s.connected} tools=${s.availableTools.length}`
        );
      }
    })
    .catch((err) => console.error("Startup migration error:", err));

  app.listen(env.PORT, () => {
    console.log(
      `DevPilot backend listening on http://localhost:${env.PORT} (DB mode: ${store.mode})`
    );
  });
}

export { app, store, orchestrator, toolManager, runLog, authService, devBridge };
