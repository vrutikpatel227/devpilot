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
    "List GitHub repositories accessible via the configured GITHUB_TOKEN.",
    {},
    async () => {
      if (!deps.github.isConfigured()) {
        return textResult({
          error: "GITHUB_TOKEN is not configured in backend .env.",
        });
      }
      const repos = await deps.github.listRepositories();
      return textResult({ count: repos.length, repos });
    }
  );

  return server;
}
