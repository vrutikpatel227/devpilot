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
import { GitHubService, parseGitHubRepoUrl } from "./services/github-service";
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
app.use(express.json({ limit: "8mb" }));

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

// ChatGPT-Grade AI Workspace Chat + Autonomous DevBridge Execution
app.post("/api/workspace/chat", async (req, res) => {
  const claims = requireAuth(req, res);
  if (!claims) return;
  const parsed = z
    .object({
      projectId: z.string().default("proj-default"),
      message: z.string().min(1),
      history: z
        .array(
          z.object({
            role: z.enum(["user", "orchestrator", "assistant"]),
            content: z.string(),
          })
        )
        .max(12)
        .default([]),
      attachments: z
        .array(
          z.object({
            name: z.string(),
            mimeType: z.string(),
            kind: z.enum(["image", "pdf", "text"]),
            dataUrl: z.string().optional(),
            textContent: z.string().optional(),
          })
        )
        .max(5)
        .default([]),
    })
    .safeParse(req.body ?? {});

  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  let project = await store.getProject(parsed.data.projectId);
  if (!project) {
    const userProjects = await store.listProjects(claims.sub);
    project = userProjects[0];
  }
  const projectId = project?.id ?? parsed.data.projectId;
  const workspacePath = project?.workspacePath || "workspace";
  const bridgeConnected = devBridge.getStatus().connected;
  const ghStatus = github.getStatus();
  const activeRepo =
    parseGitHubRepoUrl(project?.repositoryUrl) || ghStatus.parsedRepo;

  liveBus.setAgentActivity({
    agentId: "orchestrator",
    agentName: "DevPilot Core",
    role: "AI Workspace Assistant",
    status: "Working",
    currentTask: parsed.data.message.slice(0, 80),
    projectId,
    startedAt: new Date().toISOString(),
  });

  const historyText = parsed.data.history
    .slice(-6)
    .map((h) => `${h.role === "user" ? "User" : "DevPilot"}: ${h.content}`)
    .join("\n");

  const systemPrompt = `You are DevPilot AI, an intelligent software development assistant inside the user's AI Workspace (just like ChatGPT + autonomous coding agents).
Active Project: ${project?.name ?? "Default Workspace"} (${projectId})
Workspace Path: ${workspacePath}
DevBridge Local Execution Connected: ${bridgeConnected ? "YES" : "NO"}
GitHub Connected Repo: ${activeRepo ? `${activeRepo.owner}/${activeRepo.repo}` : "NONE"} (Write Token: ${ghStatus.hasToken ? "YES" : "NO"})

Respond clearly and helpfully to any question, coding request, or debugging task.
ONLY if the user explicitly asks to perform an action on their project files, terminal, or GitHub repo, append ONE JSON block at the very end in \`\`\`json ... \`\`\` format:
- Create/update a local file: {"action":"write_file","path":"relative/file.ext","content":"...","reason":"short reason"}
- Run terminal command: {"action":"run_command","command":"...","reason":"short reason"}
- Read a local file: {"action":"read_file","path":"relative/file.ext"}
- List local workspace files: {"action":"list_dir","path":"."}
- List GitHub repo files: {"action":"github_list_files","path":""}
- Read GitHub repo file: {"action":"github_read_file","path":"README.md"}
- Commit file to GitHub (on safe devpilot/* branch): {"action":"github_commit_file","path":"README.md","content":"...","branch":"devpilot/update","message":"Update README"}
- Create multi-agent sprint plan: {"action":"plan_tasks","request":"..."}
For normal questions or explanations, just reply directly in clear text/markdown without any JSON action block.`;

  const attachmentNotes = parsed.data.attachments
    .map((att) => {
      if (att.kind === "text" && att.textContent) {
        return `--- Attached File: ${att.name} ---\n${att.textContent.slice(0, 6000)}`;
      }
      if (att.kind === "pdf") {
        let extracted = att.textContent?.trim() || "";
        if (!extracted && att.dataUrl) {
          const b64 = att.dataUrl.split(",")[1] || "";
          const raw = Buffer.from(b64, "base64").toString("latin1");
          const matches = raw.match(/\(([^()]{3,160})\)/g) || [];
          extracted = matches
            .map((m) => m.slice(1, -1))
            .filter((s) => /[a-zA-Z0-9]/.test(s))
            .slice(0, 120)
            .join(" ");
        }
        return `--- Attached PDF: ${att.name} ---\n${extracted ? extracted.slice(0, 4000) : "(PDF binary attached — describe what you want fixed or generated from this document.)"}`;
      }
      return `--- Attached Image Reference: ${att.name} (${att.mimeType}) ---`;
    })
    .join("\n\n");

  const baseMessage = attachmentNotes
    ? `${parsed.data.message}\n\n${attachmentNotes}`
    : parsed.data.message;

  const userPrompt = historyText
    ? `Recent conversation:\n${historyText}\n\nCurrent user message:\n${baseMessage}`
    : baseMessage;

  const llmRes = await llm.complete(systemPrompt, userPrompt, parsed.data.attachments);

  let replyText = llmRes.text.trim();
  let actionPayload: Record<string, unknown> | null = null;

  // Extract optional JSON action block from LLM response
  const jsonMatch = replyText.match(/```json\s*([\s\S]*?)```/i);
  if (jsonMatch?.[1]) {
    try {
      actionPayload = JSON.parse(jsonMatch[1].trim()) as Record<string, unknown>;
      replyText = replyText.replace(jsonMatch[0], "").trim();
    } catch {
      actionPayload = null;
    }
  }

  // Deterministic fallback if no LLM key is configured or LLM didn't emit JSON for explicit file/command intent
  const lower = parsed.data.message.toLowerCase();
  if (!actionPayload) {
    const fileMatch = parsed.data.message.match(
      /(?:create|make|write)\s+(?:a\s+)?file\s+(?:named\s+)?["'`]?([a-zA-Z0-9_.\-\/\\]+)["'`]?(?:\s+(?:with\s+content|containing)\s+([\s\S]+))?/i
    );
    if (fileMatch?.[1]) {
      actionPayload = {
        action: "write_file",
        path: fileMatch[1],
        content: fileMatch[2]?.trim() || `// Created by DevPilot AI\n`,
        reason: `User requested creating ${fileMatch[1]}`,
      };
    } else if (lower.startsWith("run ") || lower.includes("run command ")) {
      const cmd = parsed.data.message
        .replace(/^run\s+(?:command\s+)?/i, "")
        .trim();
      if (cmd) {
        actionPayload = {
          action: "run_command",
          command: cmd,
          reason: `User requested running command: ${cmd}`,
        };
      }
    }
  }

  let createdApproval: unknown = undefined;
  let createdTasks: unknown[] = [];

  if (actionPayload?.action === "write_file" && typeof actionPayload.path === "string") {
    const rawPath = actionPayload.path.trim();
    const targetPath =
      path.isAbsolute(rawPath) || !workspacePath || workspacePath === "workspace"
        ? rawPath
        : path.join(workspacePath, rawPath);
    const content =
      typeof actionPayload.content === "string"
        ? actionPayload.content
        : "";
    const exec = await toolManager.executeDevBridgeTool({
      userId: claims.sub,
      projectId,
      agentName: "DevPilot Workspace Agent",
      toolName: "write_file",
      category: "write_file",
      targetPath,
      args: { path: targetPath, content },
    });
    if (exec.approvalId) {
      createdApproval = await store.getApproval(exec.approvalId);
    }
    if (!replyText) {
      replyText = `Prepared file **${rawPath}** via SafeGuard. Click **Approve** below to write it via DevBridge.`;
    }
  } else if (
    actionPayload?.action === "run_command" &&
    typeof actionPayload.command === "string"
  ) {
    const exec = await toolManager.executeDevBridgeTool({
      userId: claims.sub,
      projectId,
      agentName: "DevPilot Terminal Agent",
      toolName: "run_command",
      category: "run_command",
      command: actionPayload.command,
      args: {
        command: actionPayload.command,
        cwd: workspacePath,
      },
    });
    if (exec.approvalId) {
      createdApproval = await store.getApproval(exec.approvalId);
    }
    if (!replyText) {
      replyText = `Command \`${actionPayload.command}\` is queued in SafeGuard. Click **Approve** to execute.`;
    }
  } else if (
    (actionPayload?.action === "read_file" || actionPayload?.action === "list_dir") &&
    bridgeConnected
  ) {
    const toolName = actionPayload.action === "read_file" ? "read_file" : "list_directory";
    const rel = typeof actionPayload.path === "string" ? actionPayload.path : ".";
    const targetPath =
      path.isAbsolute(rel) || !workspacePath || workspacePath === "workspace"
        ? rel
        : path.join(workspacePath, rel);
    const readRes = await devBridge.callTool(toolName, { path: targetPath });
    if (readRes.ok && readRes.result) {
      const snippet = JSON.stringify(readRes.result, null, 2).slice(0, 1800);
      replyText = `${replyText ? `${replyText}\n\n` : ""}**Workspace Output (${rel}):**\n\`\`\`\n${snippet}\n\`\`\``;
    } else {
      replyText = `${replyText ? `${replyText}\n\n` : ""}Could not read \`${rel}\`: ${readRes.error ?? "DevBridge unavailable"}`;
    }
  } else if (
    actionPayload?.action === "github_list_files" &&
    activeRepo
  ) {
    try {
      const files = await github.listRepoFiles(
        activeRepo.owner,
        activeRepo.repo,
        typeof actionPayload.path === "string" ? actionPayload.path : ""
      );
      const list = files
        .map((f) => `${f.type === "dir" ? "[dir]" : "[file]"} ${f.path}`)
        .join("\n");
      replyText = `${replyText ? `${replyText}\n\n` : ""}**GitHub Files (${activeRepo.owner}/${activeRepo.repo}):**\n\`\`\`\n${list}\n\`\`\``;
    } catch (err) {
      replyText = `${replyText ? `${replyText}\n\n` : ""}GitHub read failed: ${err instanceof Error ? err.message : "Error"}`;
    }
  } else if (
    actionPayload?.action === "github_read_file" &&
    activeRepo &&
    typeof actionPayload.path === "string"
  ) {
    try {
      const file = await github.getRepoFile(
        activeRepo.owner,
        activeRepo.repo,
        actionPayload.path
      );
      replyText = `${replyText ? `${replyText}\n\n` : ""}**GitHub File (${file.path}):**\n\`\`\`\n${file.content.slice(0, 2000)}\n\`\`\``;
    } catch (err) {
      replyText = `${replyText ? `${replyText}\n\n` : ""}GitHub file read failed: ${err instanceof Error ? err.message : "Error"}`;
    }
  } else if (
    actionPayload?.action === "github_commit_file" &&
    activeRepo &&
    typeof actionPayload.path === "string"
  ) {
    try {
      const branch =
        typeof actionPayload.branch === "string" && actionPayload.branch.trim()
          ? actionPayload.branch.trim()
          : "devpilot/ai-update";
      const committed = await github.commitFile({
        owner: activeRepo.owner,
        repo: activeRepo.repo,
        branch,
        filePath: actionPayload.path,
        content:
          typeof actionPayload.content === "string" ? actionPayload.content : "",
        message:
          typeof actionPayload.message === "string"
            ? actionPayload.message
            : `DevPilot AI update: ${actionPayload.path}`,
      });
      replyText = `${replyText ? `${replyText}\n\n` : ""}Committed **${committed.path}** to GitHub branch \`${committed.branch}\` (${committed.commitSha?.slice(0, 7)}).`;
    } catch (err) {
      replyText = `${replyText ? `${replyText}\n\n` : ""}GitHub commit failed: ${err instanceof Error ? err.message : "Add a GitHub Token on /github to commit changes."}`;
    }
  } else if (
    actionPayload?.action === "plan_tasks" ||
    (!llmRes.usedExternalModel && !replyText)
  ) {
    const plan = await orchestrator.createPlan({
      userId: claims.sub,
      projectId,
      request:
        typeof actionPayload?.request === "string"
          ? actionPayload.request
          : parsed.data.message,
    });
    createdTasks = plan.tasks;
    if (!replyText) {
      replyText = llmRes.usedExternalModel
        ? `Created **${plan.tasks.length}** specialist tasks for **${project?.name ?? "your project"}**.`
        : llmRes.error
        ? `(${llmRes.error}) — Created **${plan.tasks.length}** specialist tasks via local orchestrator:`
        : `Created **${plan.tasks.length}** specialist tasks for **${project?.name ?? "your project"}**:`;
    }
  }

  liveBus.setAgentActivity({
    agentId: "orchestrator",
    agentName: "DevPilot Core",
    role: "AI Workspace Assistant",
    status: createdApproval ? "Waiting Approval" : "Completed",
    currentTask: parsed.data.message.slice(0, 80),
    projectId,
    startedAt: new Date().toISOString(),
    outputSummary: replyText.slice(0, 140),
  });

  res.json({
    reply: replyText,
    usedExternalLLM: llmRes.usedExternalModel,
    provider: llmRes.provider,
    model: llmRes.model,
    approval: createdApproval,
    tasks: createdTasks,
  });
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

  // Immediately execute pending DevBridge tool or Deployment Hook upon approval in dashboard!
  let executionResult: { ok: boolean; result?: unknown; error?: string } | null = null;
  if (parsed.data.decision === "Approved" && existing.pendingPayload) {
    const p = existing.pendingPayload;
    if (p.category === "deploy_production") {
      const deployCfg = await store.getAppSetting<{
        provider?: string;
        deployHookUrl?: string;
      }>("deployment_config");
      const hookUrl = deployCfg?.deployHookUrl?.trim();
      const targetProvider =
        (typeof p.args.provider === "string" && p.args.provider) ||
        deployCfg?.provider ||
        "Render";

      if (!hookUrl) {
        executionResult = {
          ok: false,
          error: "No Deploy Hook URL configured. Add your Render or Vercel Deploy Hook URL on /deployment.",
        };
      } else {
        try {
          const hookResp = await fetch(hookUrl, { method: "POST" });
          executionResult = {
            ok: hookResp.ok,
            result: { status: hookResp.status, provider: targetProvider },
            error: hookResp.ok ? undefined : `Deploy hook returned HTTP ${hookResp.status}`,
          };
        } catch (err) {
          executionResult = {
            ok: false,
            error: err instanceof Error ? err.message : "Deploy hook request failed.",
          };
        }
      }

      liveBus.emit("deployment_update", {
        id: `DEP-${Date.now().toString(36).toUpperCase()}`,
        projectId: existing.projectId,
        provider: targetProvider,
        environment: "Production",
        status: executionResult.ok ? "Ready" : "Failed",
        createdAt: new Date().toISOString(),
        logs: [
          `[Deployment Agent] Approved ${targetProvider} production deploy (${existing.id}).`,
          executionResult.ok
            ? `[${targetProvider}] Deploy hook triggered successfully.`
            : `[${targetProvider}] ${executionResult.error}`,
        ],
      });
    } else {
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
    }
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
      provider: z.string().min(2).max(60).default("Render"),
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

app.get("/api/config/deployment", async (_req, res) => {
  const cfg = await store.getAppSetting<{
    provider?: string;
    deployHookUrl?: string;
    projectUrl?: string;
  }>("deployment_config");
  res.json({
    configured: Boolean(cfg?.deployHookUrl),
    provider: cfg?.provider || "Render",
    projectUrl: cfg?.projectUrl || "",
    hasHook: Boolean(cfg?.deployHookUrl),
  });
});

app.post("/api/config/deployment", async (req, res) => {
  const parsed = z
    .object({
      provider: z.string().min(2).max(60).default("Render"),
      deployHookUrl: z.string().url(),
      projectUrl: z.string().optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  await store.saveAppSetting("deployment_config", {
    provider: parsed.data.provider,
    deployHookUrl: parsed.data.deployHookUrl.trim(),
    projectUrl: parsed.data.projectUrl?.trim() || "",
  });
  await runLog.record({
    userId: "user-local",
    projectId: "proj-default",
    projectName: "DevPilot System",
    agentName: "Deployment and DevOps Agent",
    toolName: "devpilot_configure_deployment",
    actionSummary: `Configured ${parsed.data.provider} Deploy Hook from dashboard`,
    inputSummary: `provider=${parsed.data.provider}, hook=[REDACTED]`,
    resultSummary: "Deployment hook ready",
    approvedByUser: true,
    status: "Success",
  });
  res.json({
    configured: true,
    provider: parsed.data.provider,
    projectUrl: parsed.data.projectUrl?.trim() || "",
    hasHook: true,
  });
});

app.delete("/api/config/deployment", async (_req, res) => {
  await store.deleteAppSetting("deployment_config");
  res.json({ configured: false, provider: "Render", projectUrl: "", hasHook: false });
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

// Optional Dashboard GitHub Configuration (.env remains optional)
app.get("/api/config/github", async (_req, res) => {
  const status = github.getStatus();
  let user: unknown = undefined;
  if (status.hasToken) {
    try {
      user = await github.getAuthenticatedUser();
    } catch {
      user = undefined;
    }
  }
  res.json({ ...status, user });
});

app.post("/api/config/github", async (req, res) => {
  const parsed = z
    .object({
      repoUrl: z.string().optional(),
      token: z.string().optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const prev = await store.getAppSetting<{ repoUrl?: string; token?: string | null }>(
    "github_config"
  );
  const nextRepoUrl =
    parsed.data.repoUrl !== undefined ? parsed.data.repoUrl : prev?.repoUrl;
  const nextToken =
    parsed.data.token !== undefined && parsed.data.token.trim().length > 0
      ? parsed.data.token.trim()
      : prev?.token ?? undefined;

  github.setRuntimeConfig({
    repoUrl: nextRepoUrl,
    token: nextToken,
  });
  const status = github.getStatus();
  await store.saveAppSetting("github_config", {
    repoUrl: status.repoUrl,
    token: nextToken || null,
  });

  let user: unknown = undefined;
  if (status.hasToken) {
    try {
      user = await github.getAuthenticatedUser();
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? `GitHub token error: ${err.message}`
            : "Invalid GitHub token.",
        status,
      });
      return;
    }
  }

  let overview: unknown = undefined;
  if (status.parsedRepo) {
    try {
      overview = await github.getRepositoryOverview(
        status.parsedRepo.owner,
        status.parsedRepo.repo
      );
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? `GitHub repo error: ${err.message}`
            : "Could not access GitHub repository.",
        status: { ...status, user },
      });
      return;
    }
  }

  await runLog.record({
    userId: "user-local",
    projectId: "proj-default",
    projectName: "DevPilot System",
    agentName: "GitHub Agent",
    toolName: "devpilot_connect_github",
    actionSummary: `Connected GitHub (${status.repoUrl || "account"}) from dashboard`,
    inputSummary: `repo=${status.repoUrl || "account"}, token=${status.hasToken ? "[REDACTED]" : "none"}`,
    resultSummary: "GitHub integration active",
    approvedByUser: true,
    status: "Success",
  });

  res.json({ status: { ...status, user }, overview });
});

app.post("/api/github/repos/create", async (req, res) => {
  const parsed = z
    .object({
      name: z.string().min(2).max(100),
      description: z.string().optional(),
      isPrivate: z.boolean().default(false),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  try {
    const repo = await github.createRepository(parsed.data);
    const prev = await store.getAppSetting<{ token?: string | null }>("github_config");
    await store.saveAppSetting("github_config", {
      repoUrl: repo.htmlUrl,
      token: prev?.token ?? null,
    });
    res.status(201).json({ repo });
  } catch (err) {
    res.status(400).json({
      error:
        err instanceof Error
          ? err.message
          : "Could not create repository. Make sure your GitHub token has 'repo' scope.",
    });
  }
});

app.delete("/api/config/github", async (_req, res) => {
  await store.deleteAppSetting("github_config");
  github.clearRuntimeConfig();
  res.json(github.getStatus());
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
  const repoUrlParam = typeof req.query.repoUrl === "string" ? req.query.repoUrl : "";
  const parsedFromUrl = parseGitHubRepoUrl(repoUrlParam) || github.getStatus().parsedRepo;
  const owner =
    (typeof req.query.owner === "string" && req.query.owner) ||
    parsedFromUrl?.owner ||
    "";
  const repo =
    (typeof req.query.repo === "string" && req.query.repo) ||
    parsedFromUrl?.repo ||
    "";
  if (!owner || !repo) {
    res.status(400).json({ error: "Provide a GitHub repo URL or owner & repo." });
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

app.get("/api/github/files", async (req, res) => {
  const repoUrlParam = typeof req.query.repoUrl === "string" ? req.query.repoUrl : "";
  const parsed = parseGitHubRepoUrl(repoUrlParam) || github.getStatus().parsedRepo;
  if (!parsed) {
    res.status(400).json({ error: "Connect a GitHub repository URL first." });
    return;
  }
  const dirPath = typeof req.query.path === "string" ? req.query.path : "";
  const ref = typeof req.query.ref === "string" ? req.query.ref : undefined;
  try {
    const files = await github.listRepoFiles(parsed.owner, parsed.repo, dirPath, ref);
    res.json({ files });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : "Failed to list GitHub files.",
    });
  }
});

app.get("/api/github/file", async (req, res) => {
  const repoUrlParam = typeof req.query.repoUrl === "string" ? req.query.repoUrl : "";
  const parsed = parseGitHubRepoUrl(repoUrlParam) || github.getStatus().parsedRepo;
  const filePath = typeof req.query.path === "string" ? req.query.path : "";
  const ref = typeof req.query.ref === "string" ? req.query.ref : undefined;
  if (!parsed || !filePath) {
    res.status(400).json({ error: "Repository URL and file path are required." });
    return;
  }
  try {
    const file = await github.getRepoFile(parsed.owner, parsed.repo, filePath, ref);
    res.json(file);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : "Failed to read GitHub file.",
    });
  }
});

app.post("/api/github/commit", async (req, res) => {
  const parsedBody = z
    .object({
      repoUrl: z.string().optional(),
      branch: z.string().min(2).default("devpilot/update"),
      path: z.string().min(1),
      content: z.string(),
      message: z.string().min(2).default("Update file via DevPilot"),
    })
    .safeParse(req.body ?? {});
  if (!parsedBody.success) {
    res.status(400).json({ error: parsedBody.error.flatten() });
    return;
  }
  const parsedRepo =
    parseGitHubRepoUrl(parsedBody.data.repoUrl) || github.getStatus().parsedRepo;
  if (!parsedRepo) {
    res.status(400).json({ error: "Connect a GitHub repository URL first." });
    return;
  }
  try {
    const result = await github.commitFile({
      owner: parsedRepo.owner,
      repo: parsedRepo.repo,
      branch: parsedBody.data.branch,
      filePath: parsedBody.data.path,
      content: parsedBody.data.content,
      message: parsedBody.data.message,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "GitHub commit failed.",
    });
  }
});

app.post("/api/github/pr", async (req, res) => {
  const parsedBody = z
    .object({
      repoUrl: z.string().optional(),
      title: z.string().min(2),
      head: z.string().min(2),
      base: z.string().optional(),
      body: z.string().optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsedBody.success) {
    res.status(400).json({ error: parsedBody.error.flatten() });
    return;
  }
  const parsedRepo =
    parseGitHubRepoUrl(parsedBody.data.repoUrl) || github.getStatus().parsedRepo;
  if (!parsedRepo) {
    res.status(400).json({ error: "Connect a GitHub repository URL first." });
    return;
  }
  try {
    const pr = await github.createPullRequest({
      owner: parsedRepo.owner,
      repo: parsedRepo.repo,
      title: parsedBody.data.title,
      head: parsedBody.data.head,
      base: parsedBody.data.base,
      body: parsedBody.data.body,
    });
    res.json(pr);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "Pull request creation failed.",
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

      const savedGithub = await store.getAppSetting<{
        repoUrl?: string;
        token?: string | null;
      }>("github_config");
      if (savedGithub?.repoUrl || savedGithub?.token) {
        github.setRuntimeConfig({
          repoUrl: savedGithub.repoUrl,
          token: savedGithub.token ?? undefined,
        });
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
