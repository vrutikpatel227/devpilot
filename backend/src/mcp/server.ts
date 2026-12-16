import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { DataStore } from "../db/store";
import { DevPilotOrchestrator } from "../agents/orchestrator";
import { ToolExecutionManager } from "../services/tool-manager";
import { GitHubService } from "../services/github-service";
import { RunLogService } from "../services/runlog";
import { liveBus } from "../services/event-bus";

function textResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

export function createDevPilotMcpServer(deps: {
  store: DataStore;
  orchestrator: DevPilotOrchestrator;
  toolManager: ToolExecutionManager;
  github: GitHubService;
  runLog: RunLogService;
  mcpUserId?: string;
}) {
  const userId = deps.mcpUserId || "user-local";
  const server = new McpServer({
    name: "devpilot-mcp-server",
    version: "0.1.0",
  });

  const register = (
    name: string,
    description: string,
    schema: Record<string, z.ZodTypeAny>,
    handler: (args: Record<string, unknown>) => Promise<ReturnType<typeof textResult>>
  ) => {
    (server.tool as unknown as (...args: unknown[]) => void)(
      name,
      description,
      schema,
      handler
    );
  };

  register(
    "devpilot_create_plan",
    "Analyze a software development request and create a specialist agent task plan.",
    {
      projectId: z.string().default("proj-default"),
      request: z.string().min(3),
    },
    async (args) => {
      const plan = await deps.orchestrator.createPlan({
        userId,
        projectId: String(args.projectId ?? "proj-default"),
        request: String(args.request ?? ""),
      });
      return textResult(plan);
    }
  );

  register(
    "devpilot_list_agents",
    "List all registered DevPilot specialist agents and their current status.",
    {},
    async () => {
      const agents = await deps.store.listAgents();
      return textResult({ count: agents.length, agents });
    }
  );

  register(
    "devpilot_get_task_status",
    "Retrieve status and output for a specific task or list all tasks for a project.",
    {
      taskId: z.string().optional(),
      projectId: z.string().optional(),
    },
    async (args) => {
      const taskId = typeof args.taskId === "string" ? args.taskId : undefined;
      const projectId = typeof args.projectId === "string" ? args.projectId : undefined;
      if (taskId) {
        const task = await deps.store.getTask(taskId);
        return textResult(task ?? { error: `Task ${taskId} not found.` });
      }
      const tasks = await deps.store.listTasks(projectId);
      return textResult({ count: tasks.length, tasks });
    }
  );

  register(
    "devpilot_update_task_status",
    "Update a task's execution status (Pending, In Progress, Waiting Approval, Completed, Failed), record agent output, and update Live Agent Activity on the dashboard.",
    {
      taskId: z.string().min(2),
      status: z.enum([
        "Pending",
        "In Progress",
        "Waiting for Approval",
        "Completed",
        "Failed",
      ]),
      agentName: z.string().optional(),
      output: z.string().optional(),
      errorDetails: z.string().optional(),
    },
    async (args) => {
      const taskId = String(args.taskId ?? "");
      const existing = await deps.store.getTask(taskId);
      if (!existing) {
        return textResult({ error: `Task ${taskId} not found.` });
      }
      const nextStatus = args.status as
        | "Pending"
        | "In Progress"
        | "Waiting for Approval"
        | "Completed"
        | "Failed";
      const agentName =
        typeof args.agentName === "string" && args.agentName.trim()
          ? args.agentName.trim()
          : existing.assignedAgent;
      const updated = {
        ...existing,
        assignedAgent: agentName,
        status: nextStatus,
        output:
          typeof args.output === "string" ? args.output : existing.output,
        errorDetails:
          typeof args.errorDetails === "string"
            ? args.errorDetails
            : existing.errorDetails,
        completionTime:
          nextStatus === "Completed" || nextStatus === "Failed"
            ? new Date().toISOString()
            : existing.completionTime,
      };
      await deps.store.saveTask(updated);

      const liveStatus:
        | "Idle"
        | "Working"
        | "Waiting Approval"
        | "Completed"
        | "Failed" =
        nextStatus === "In Progress"
          ? "Working"
          : nextStatus === "Waiting for Approval"
          ? "Waiting Approval"
          : nextStatus === "Completed"
          ? "Completed"
          : nextStatus === "Failed"
          ? "Failed"
          : "Idle";

      liveBus.setAgentActivity({
        agentId: agentName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        agentName,
        role: existing.title,
        status: liveStatus,
        currentTask: existing.title,
        projectId: existing.projectId,
        startedAt: existing.startTime || new Date().toISOString(),
        outputSummary: updated.output,
      });
      liveBus.emit("task_update", updated);

      await deps.runLog.record({
        userId,
        projectId: existing.projectId,
        projectName: existing.projectId,
        taskId: existing.id,
        agentName,
        toolName: "devpilot_update_task_status",
        actionSummary: `${agentName} -> ${nextStatus}: ${existing.title}`,
        inputSummary: `taskId=${existing.id}`,
        resultSummary: updated.output || nextStatus,
        approvedByUser: true,
        status: nextStatus === "Failed" ? "Failed" : "Success",
      });

      return textResult({ updated: true, task: updated });
    }
  );

  register(
    "devpilot_dispatch_agent",
    "Mark a specialist agent as Working on a project/task so it appears live on the DevPilot Live Agents dashboard.",
    {
      projectId: z.string().default("proj-default"),
      agentName: z.string().min(2),
      taskTitle: z.string().min(2),
      taskId: z.string().optional(),
      status: z
        .enum(["Working", "Waiting Approval", "Completed", "Failed"])
        .default("Working"),
      outputSummary: z.string().optional(),
    },
    async (args) => {
      const projectId = String(args.projectId ?? "proj-default");
      const agentName = String(args.agentName ?? "Specialist Agent");
      const taskTitle = String(args.taskTitle ?? "Executing task");
      const status = (args.status as
        | "Working"
        | "Waiting Approval"
        | "Completed"
        | "Failed") ?? "Working";

      if (typeof args.taskId === "string" && args.taskId.trim()) {
        const t = await deps.store.getTask(args.taskId.trim());
        if (t) {
          const mapped =
            status === "Working"
              ? "In Progress"
              : status === "Waiting Approval"
              ? "Waiting for Approval"
              : status === "Completed"
              ? "Completed"
              : "Failed";
          const next = {
            ...t,
            status: mapped as typeof t.status,
            output:
              typeof args.outputSummary === "string"
                ? args.outputSummary
                : t.output,
            completionTime:
              mapped === "Completed" || mapped === "Failed"
                ? new Date().toISOString()
                : t.completionTime,
          };
          await deps.store.saveTask(next);
          liveBus.emit("task_update", next);
        }
      }

      const live = liveBus.setAgentActivity({
        agentId: agentName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        agentName,
        role: taskTitle,
        status,
        currentTask: taskTitle,
        projectId,
        startedAt: new Date().toISOString(),
        outputSummary:
          typeof args.outputSummary === "string" ? args.outputSummary : undefined,
      });

      return textResult({ dispatched: true, activity: live });
    }
  );

  register(
    "devpilot_project_summary",
    "Get project metadata, workspace path, and database/DevBridge readiness.",
    {
      projectId: z.string().default("proj-default"),
    },
    async (args) => {
      const projectId = String(args.projectId ?? "proj-default");
      const project = await deps.store.getProject(projectId);
      if (!project) return textResult({ error: `Project ${projectId} not found.` });
      const tasks = await deps.store.listTasks(projectId);
      return textResult({ project, taskCount: tasks.length });
    }
  );

  register(
    "devpilot_explain_error",
    "Explain a technical error starting with WHY it occurred, in English or Hinglish.",
    {
      projectId: z.string().default("proj-default"),
      errorMessage: z.string().min(2),
      filePath: z.string().optional(),
      language: z.enum(["en", "hinglish"]).default("en"),
    },
    async (args) => {
      const errorMessage = String(args.errorMessage ?? "");
      const language = args.language === "hinglish" ? "hinglish" : "en";
      const projectId = String(args.projectId ?? "proj-default");
      const explained = deps.orchestrator.explainError({
        errorMessage,
        language,
      });
      const report = {
        id: `ERR-${Date.now().toString(36).toUpperCase()}`,
        projectId,
        taskId: "TSK-DEBUG",
        filePath: typeof args.filePath === "string" ? args.filePath : "runtime",
        line: 1,
        title: errorMessage.slice(0, 80),
        message: errorMessage,
        severity: "High",
        explanationEn: language === "en" ? explained.why : explained.why,
        explanationHinglish: language === "hinglish" ? explained.why : explained.why,
        consequences: explained.consequences,
        suggestedFix: explained.suggestedFix,
        status: "Fix Proposed",
      };
      liveBus.setAgentActivity({
        agentId: "agent-debugger",
        agentName: "Debugger Agent",
        role: "Root Cause Investigation",
        status: "Completed",
        currentTask: `Diagnosed error: ${errorMessage.slice(0, 60)}`,
        projectId,
        startedAt: new Date().toISOString(),
        outputSummary: explained.suggestedFix,
      });
      liveBus.emit("debug_update", report);
      return textResult({ ...explained, report });
    }
  );

  register(
    "devpilot_run_tests",
    "Run project tests via SafeGuard + DevBridge MCP and stream live results to /testing.",
    {
      projectId: z.string().default("proj-default"),
      command: z.string().default("pnpm test"),
      approvalId: z.string().optional(),
    },
    async (args) => {
      const projectId = String(args.projectId ?? "proj-default");
      const command = String(args.command ?? "pnpm test");
      const res = await deps.toolManager.executeDevBridgeTool({
        userId,
        projectId,
        agentName: "Testing and QA Agent",
        toolName: "run_command",
        category: "run_command",
        args: { command },
        command,
        approvalId: typeof args.approvalId === "string" ? args.approvalId : undefined,
      });
      liveBus.emit("test_update", {
        id: `TST-${Date.now().toString(36).toUpperCase()}`,
        projectId,
        name: command,
        framework: "Vitest",
        status: res.requiresApproval
          ? "Running"
          : res.ok
          ? "Passed"
          : "Failed",
        output: res.ok ? res.result : res.error,
        lastRun: new Date().toISOString(),
      });
      return textResult(res);
    }
  );

  register(
    "devpilot_open_project",
    "Open or register a local workspace folder (e.g. on Desktop) as the active DevPilot project.",
    {
      name: z.string().min(1),
      workspacePath: z.string().min(1),
      framework: z.string().optional(),
      repositoryUrl: z.string().optional(),
    },
    async (args) => {
      const name = String(args.name ?? "Workspace Project");
      const workspacePath = String(args.workspacePath ?? "");
      const existing = (await deps.store.listProjects(userId)).find(
        (p) =>
          p.workspacePath.toLowerCase() === workspacePath.toLowerCase() ||
          p.name.toLowerCase() === name.toLowerCase()
      );
      if (existing) {
        liveBus.emit("project_update", existing);
        liveBus.setAgentActivity({
          agentId: "agent-repo",
          agentName: "Repository Analysis Agent",
          role: "Workspace & Repo Mapping",
          status: "Completed",
          currentTask: `Opened workspace ${existing.name}`,
          projectId: existing.id,
          startedAt: new Date().toISOString(),
          outputSummary: `Active path: ${existing.workspacePath}`,
        });
        return textResult({ opened: true, existing: true, project: existing });
      }
      const now = new Date().toISOString();
      const project = {
        id: `proj-${Date.now().toString(36)}`,
        userId,
        name,
        description: `Opened via MCP for ${workspacePath}`,
        workspacePath,
        repositoryUrl: typeof args.repositoryUrl === "string" ? args.repositoryUrl : "",
        branch: "devpilot/init",
        framework: typeof args.framework === "string" ? args.framework : "TypeScript",
        databaseProvider: "Neon PostgreSQL" as const,
        status: "Idle" as const,
        healthScore: 100,
        techStack: [typeof args.framework === "string" ? args.framework : "TypeScript"],
        createdAt: now,
        updatedAt: now,
      };
      await deps.store.saveProject(project);
      liveBus.emit("project_update", project);
      liveBus.setAgentActivity({
        agentId: "agent-repo",
        agentName: "Repository Analysis Agent",
        role: "Workspace & Repo Mapping",
        status: "Completed",
        currentTask: `Registered & opened ${project.name}`,
        projectId: project.id,
        startedAt: now,
        outputSummary: `Active path: ${project.workspacePath}`,
      });
      return textResult({ opened: true, existing: false, project });
    }
  );

  register(
    "devpilot_list_files",
    "List files and folders inside the active workspace via DevBridge MCP.",
    {
      projectId: z.string().default("proj-default"),
      directoryPath: z.string().default("."),
    },
    async (args) => {
      const directoryPath = String(args.directoryPath ?? ".");
      const res = await deps.toolManager.executeDevBridgeTool({
        userId,
        projectId: String(args.projectId ?? "proj-default"),
        agentName: "File and Workspace Agent",
        toolName: "list_files",
        category: "read_file",
        args: { path: directoryPath },
        targetPath: directoryPath,
      });
      return textResult(res);
    }
  );

  register(
    "devpilot_read_file",
    "Read a file inside the authorized workspace via DevBridge MCP (SafeGuard-checked).",
    {
      projectId: z.string().default("proj-default"),
      filePath: z.string().min(1),
    },
    async (args) => {
      const filePath = String(args.filePath ?? "");
      const res = await deps.toolManager.executeDevBridgeTool({
        userId,
        projectId: String(args.projectId ?? "proj-default"),
        agentName: "File and Workspace Agent",
        toolName: "read_file",
        category: "read_file",
        args: { path: filePath },
        targetPath: filePath,
      });
      return textResult(res);
    }
  );

  register(
    "devpilot_create_file",
    "Create or overwrite a file via DevBridge MCP. Requires explicit SafeGuard approval.",
    {
      projectId: z.string().default("proj-default"),
      filePath: z.string().min(1),
      content: z.string(),
      approvalId: z.string().optional(),
    },
    async (args) => {
      const filePath = String(args.filePath ?? "");
      const res = await deps.toolManager.executeDevBridgeTool({
        userId,
        projectId: String(args.projectId ?? "proj-default"),
        agentName: "File and Workspace Agent",
        toolName: "write_file",
        category: "write_file",
        args: { path: filePath, content: String(args.content ?? "") },
        targetPath: filePath,
        approvalId: typeof args.approvalId === "string" ? args.approvalId : undefined,
      });
      return textResult(res);
    }
  );

  register(
    "devpilot_run_command",
    "Execute an approved command in the authorized workspace via DevBridge MCP.",
    {
      projectId: z.string().default("proj-default"),
      command: z.string().min(1),
      approvalId: z.string().optional(),
    },
    async (args) => {
      const command = String(args.command ?? "");
      const res = await deps.toolManager.executeDevBridgeTool({
        userId,
        projectId: String(args.projectId ?? "proj-default"),
        agentName: "Terminal and Command Agent",
        toolName: "run_command",
        category: "run_command",
        args: { command },
        command,
        approvalId: typeof args.approvalId === "string" ? args.approvalId : undefined,
      });
      return textResult(res);
    }
  );

  register(
    "devpilot_get_pending_approvals",
    "List SafeGuard approval requests waiting for user decision.",
    { projectId: z.string().optional() },
    async (args) => {
      const projectId = typeof args.projectId === "string" ? args.projectId : undefined;
      const all = await deps.store.listApprovals(projectId);
      const pending = all.filter((a) => a.status === "Pending");
      return textResult({ count: pending.length, approvals: pending });
    }
  );

  register(
    "devpilot_approve_action",
    "Approve a pending SafeGuard operation directly from ChatGPT/MCP after user confirmation.",
    { approvalId: z.string().min(1) },
    async (args) => {
      const approvalId = String(args.approvalId ?? "");
      const apr = await deps.store.getApproval(approvalId);
      if (!apr) return textResult({ error: `Approval ${approvalId} not found.` });
      const updated = {
        ...apr,
        status: "Approved" as const,
        decidedAt: new Date().toISOString(),
      };
      await deps.store.saveApproval(updated);
      liveBus.emit("approval_update", updated);
      liveBus.setAgentActivity({
        agentId: "agent-safeguard",
        agentName: "SafeGuard Agent",
        role: "Mandatory Security Gate",
        status: "Completed",
        currentTask: `Rejected ${updated.id} via MCP`,
        projectId: updated.projectId,
        startedAt: new Date().toISOString(),
        outputSummary: updated.title,
      });
      liveBus.emit("approval_update", updated);
      liveBus.setAgentActivity({
        agentId: "agent-safeguard",
        agentName: "SafeGuard Agent",
        role: "Mandatory Security Gate",
        status: "Completed",
        currentTask: `Approved ${updated.id} via MCP`,
        projectId: updated.projectId,
        startedAt: new Date().toISOString(),
        outputSummary: updated.title,
      });
      await deps.runLog.record({
        userId: apr.userId,
        projectId: apr.projectId,
        projectName: apr.projectName,
        taskId: apr.taskId,
        agentName: "SafeGuard Agent",
        toolName: "devpilot_approve_action",
        actionSummary: `Approved via MCP: ${apr.title}`,
        inputSummary: `approvalId=${apr.id}`,
        resultSummary: "Approval granted by user in MCP client",
        approvedByUser: true,
        status: "Success",
      });
      return textResult({
        ...updated,
        nextStep: `Approval ${updated.id} granted. You can now re-run the gated tool passing approvalId "${updated.id}".`,
      });
    }
  );

  register(
    "devpilot_reject_action",
    "Reject a pending SafeGuard operation directly from ChatGPT/MCP.",
    { approvalId: z.string().min(1) },
    async (args) => {
      const approvalId = String(args.approvalId ?? "");
      const apr = await deps.store.getApproval(approvalId);
      if (!apr) return textResult({ error: `Approval ${approvalId} not found.` });
      const updated = {
        ...apr,
        status: "Rejected" as const,
        decidedAt: new Date().toISOString(),
      };
      await deps.store.saveApproval(updated);
      liveBus.emit("approval_update", updated);
      liveBus.setAgentActivity({
        agentId: "agent-safeguard",
        agentName: "SafeGuard Agent",
        role: "Mandatory Security Gate",
        status: "Completed",
        currentTask: `Rejected ${updated.id} via MCP`,
        projectId: updated.projectId,
        startedAt: new Date().toISOString(),
        outputSummary: updated.title,
      });
      liveBus.emit("approval_update", updated);
      liveBus.setAgentActivity({
        agentId: "agent-safeguard",
        agentName: "SafeGuard Agent",
        role: "Mandatory Security Gate",
        status: "Completed",
        currentTask: `Approved ${updated.id} via MCP`,
        projectId: updated.projectId,
        startedAt: new Date().toISOString(),
        outputSummary: updated.title,
      });
      await deps.runLog.record({
        userId: apr.userId,
        projectId: apr.projectId,
        projectName: apr.projectName,
        taskId: apr.taskId,
        agentName: "SafeGuard Agent",
        toolName: "devpilot_reject_action",
        actionSummary: `Rejected via MCP: ${apr.title}`,
        inputSummary: `approvalId=${apr.id}`,
        resultSummary: "Operation rejected by user in MCP client",
        approvedByUser: false,
        status: "Blocked",
      });
      return textResult(updated);
    }
  );

  register(
    "devpilot_get_audit_log",
    "Retrieve secret-masked RunLog audit history.",
    { projectId: z.string().optional() },
    async (args) => {
      const projectId = typeof args.projectId === "string" ? args.projectId : undefined;
      const logs = await deps.runLog.list(projectId);
      return textResult({ count: logs.length, logs });
    }
  );

  register(
    "devpilot_list_repositories",
    "List GitHub repositories accessible via the connected GitHub account.",
    {},
    async () => {
      if (!deps.github.isConfigured()) {
        return textResult({
          error: "GitHub token is not configured. Add your GitHub token on the GitHub page (/github).",
        });
      }
      const repos = await deps.github.listRepositories();
      return textResult({ count: repos.length, repos });
    }
  );

  register(
    "devpilot_github_create_repo",
    "Create a new repository on the user's connected GitHub account and select it as active.",
    {
      name: z.string().min(2),
      description: z.string().optional(),
      isPrivate: z.boolean().default(false),
    },
    async (args) => {
      if (!deps.github.isConfigured()) {
        return textResult({
          error: "Connect your GitHub token on /github first.",
        });
      }
      const repo = await deps.github.createRepository({
        name: String(args.name ?? ""),
        description: typeof args.description === "string" ? args.description : undefined,
        isPrivate: Boolean(args.isPrivate),
      });
      return textResult({ created: true, repo });
    }
  );

  register(
    "devpilot_github_commit",
    "Commit a file to a safe non-main branch on the connected GitHub repository.",
    {
      owner: z.string().optional(),
      repo: z.string().optional(),
      branch: z.string().default("devpilot/update"),
      filePath: z.string().min(1),
      content: z.string(),
      message: z.string().default("Update via DevPilot MCP"),
    },
    async (args) => {
      const status = deps.github.getStatus();
      const owner =
        typeof args.owner === "string" && args.owner
          ? args.owner
          : status.parsedRepo?.owner;
      const repo =
        typeof args.repo === "string" && args.repo
          ? args.repo
          : status.parsedRepo?.repo;
      if (!owner || !repo) {
        return textResult({
          error: "No active GitHub repository. Select or create one on /github.",
        });
      }
      const res = await deps.github.commitFile({
        owner,
        repo,
        branch: String(args.branch ?? "devpilot/update"),
        filePath: String(args.filePath ?? ""),
        content: String(args.content ?? ""),
        message: String(args.message ?? "Update via DevPilot MCP"),
      });
      return textResult({ committed: true, ...res });
    }
  );

  return server;
}
