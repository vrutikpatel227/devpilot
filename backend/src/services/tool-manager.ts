import { DataStore } from "../db/store";
import { SafeGuard } from "../security/safeguard";
import { ApprovalRecord, OperationCategory } from "../types/domain";
import { DevBridgeClient } from "./devbridge-client";
import { RunLogService } from "./runlog";
import { liveBus } from "./event-bus";

export class ToolExecutionManager {
  constructor(
    private readonly store: DataStore,
    private readonly devBridge: DevBridgeClient,
    private readonly runLog: RunLogService
  ) {}

  async executeDevBridgeTool(params: {
    userId: string;
    projectId: string;
    taskId?: string;
    agentName: string;
    toolName: string;
    category: OperationCategory;
    args: Record<string, unknown>;
    targetPath?: string;
    command?: string;
    approvalId?: string;
  }): Promise<{ ok: boolean; requiresApproval?: boolean; approvalId?: string; result?: unknown; error?: string; nextStep?: string }> {
    let resolvedProjectId = params.projectId;
    let project = await this.store.getProject(resolvedProjectId);
    if (!project) {
      const userProjects = await this.store.listProjects(params.userId);
      if (userProjects.length > 0) {
        project = userProjects[0];
        resolvedProjectId = project.id;
      } else {
        const now = new Date().toISOString();
        project = {
          id: `proj-${Date.now().toString(36)}`,
          userId: params.userId,
          name: "Default Workspace",
          description: "Auto-initialized DevPilot workspace.",
          workspacePath: "C:\\devpilot-workspace",
          repositoryUrl: "",
          branch: "devpilot/init",
          framework: "TypeScript",
          databaseProvider: "Neon PostgreSQL",
          status: "Idle",
          healthScore: 100,
          techStack: ["TypeScript"],
          createdAt: now,
          updatedAt: now,
        };
        await this.store.saveProject(project);
        resolvedProjectId = project.id;
      }
    }
    const startedAt = new Date().toISOString();
    const agentSlug = params.agentName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    liveBus.setAgentActivity({
      agentId: agentSlug,
      agentName: params.agentName,
      role: "Specialist Execution",
      status: "Working",
      currentTask: `Running ${params.toolName} on ${params.targetPath ?? params.command ?? resolvedProjectId}`,
      projectId: resolvedProjectId,
      startedAt,
    });

    const workspaceRoot = project?.workspacePath;

    let approval: ApprovalRecord | undefined;
    if (params.approvalId) {
      approval = await this.store.getApproval(params.approvalId);
    }

    const policy = SafeGuard.checkPolicy({
      category: params.category,
      targetPath: params.targetPath,
      workspaceRoot,
      command: params.command,
      branch: project?.branch,
      approval: approval ?? null,
    });

    if (policy.blocked) {
      await this.runLog.record({
        userId: params.userId,
        projectId: params.projectId,
        projectName: project?.name ?? params.projectId,
        taskId: params.taskId,
        agentName: params.agentName,
        toolName: params.toolName,
        actionSummary: `Blocked: ${policy.reason}`,
        inputSummary: JSON.stringify(params.args),
        resultSummary: policy.reason,
        approvedByUser: false,
        status: "Blocked",
      });
      return { ok: false, error: policy.reason };
    }

    if (policy.requiresApproval) {
      let resolvedTaskId = params.taskId;
      const existingTask = resolvedTaskId
        ? await this.store.getTask(resolvedTaskId)
        : undefined;
      if (!existingTask) {
        resolvedTaskId = `TSK-${Date.now().toString(36).toUpperCase()}`;
        await this.store.saveTask({
          id: resolvedTaskId,
          projectId: resolvedProjectId,
          userId: params.userId,
          title: `${params.toolName} (${params.agentName})`,
          description: `Approval-gated operation: ${params.targetPath ?? params.command ?? params.toolName}`,
          userRequest: `Execute ${params.toolName}`,
          assignedAgent: params.agentName,
          dependencies: [],
          status: "Waiting for Approval",
          approvalRequired: true,
          priority: "High",
          startTime: new Date().toISOString(),
        });
      }

      const newApproval: ApprovalRecord = {
        id: `APR-${Date.now().toString(36).toUpperCase()}`,
        taskId: resolvedTaskId!,
        projectId: resolvedProjectId,
        projectName: project?.name ?? resolvedProjectId,
        userId: params.userId,
        actionType:
          params.category === "run_command"
            ? "Terminal Command"
            : params.category === "install_dependencies"
            ? "Dependency Install"
            : params.category === "database_migration"
            ? "Database Migration"
            : params.category === "deploy_production"
            ? "Production Deployment"
            : "File Write",
        title: `${params.toolName} requested by ${params.agentName}`,
        whatWillHappen: `Execute ${params.toolName} on ${params.targetPath ?? params.command ?? params.projectId}`,
        affectedResources: [
          params.targetPath ?? params.command ?? project?.workspacePath ?? params.projectId,
        ],
        whyRequired: `Requested by ${params.agentName} to advance task ${params.taskId ?? "workflow"}.`,
        potentialConsequences:
          "Modifies workspace files or executes a command in the authorized workspace.",
        commandOrDiffPreview: params.command ?? JSON.stringify(params.args, null, 2),
        requestedByAgent: params.agentName,
        status: "Pending",
        requestedAt: new Date().toISOString(),
        pendingPayload: {
          toolName: params.toolName,
          category: params.category,
          args: params.args,
          targetPath: params.targetPath,
          command: params.command,
        },
      };
      await this.store.saveApproval(newApproval);
      liveBus.emit("approval_update", newApproval);
      liveBus.setAgentActivity({
        agentId: agentSlug,
        agentName: params.agentName,
        role: "Specialist Execution",
        status: "Waiting Approval",
        currentTask: `Waiting SafeGuard approval ${newApproval.id} for ${params.toolName}`,
        projectId: resolvedProjectId,
        startedAt,
      });
      await this.runLog.record({
        userId: params.userId,
        projectId: resolvedProjectId,
        projectName: project?.name ?? resolvedProjectId,
        taskId: resolvedTaskId,
        agentName: "SafeGuard Agent",
        toolName: "devpilot_request_approval",
        actionSummary: `Approval required for ${params.toolName}`,
        inputSummary: JSON.stringify(params.args),
        resultSummary: `Created ${newApproval.id}`,
        approvedByUser: null,
        status: "Pending",
      });

      return {
        ok: false,
        requiresApproval: true,
        approvalId: newApproval.id,
        error: policy.reason,
        nextStep: `Ask the user to confirm approval in chat (or in Dashboard /approvals). Once confirmed, call devpilot_approve_action with approvalId "${newApproval.id}", then re-run this tool with approvalId "${newApproval.id}".`,
      };
    }

    const exec = await this.devBridge.callTool(params.toolName, params.args);

    liveBus.setAgentActivity({
      agentId: agentSlug,
      agentName: params.agentName,
      role: "Specialist Execution",
      status: exec.ok ? "Completed" : "Failed",
      currentTask: `${params.toolName} ${exec.ok ? "completed" : "failed"}`,
      projectId: resolvedProjectId,
      startedAt,
      outputSummary: exec.ok ? "Executed via DevBridge MCP" : exec.error,
    });

    if (params.toolName === "run_command") {
      liveBus.emit("terminal_output", {
        id: `cmd-${Date.now()}`,
        projectId: resolvedProjectId,
        command: params.command ?? "",
        cwd: workspaceRoot ?? "",
        exitCode: exec.ok ? 0 : 1,
        output: exec.ok ? exec.result : exec.error,
        timestamp: new Date().toISOString(),
      });
    }

    if (approval && approval.status === "Approved") {
      await this.store.saveApproval({ ...approval, consumed: true });
    }

    await this.runLog.record({
      userId: params.userId,
      projectId: params.projectId,
      projectName: project?.name ?? params.projectId,
      taskId: params.taskId,
      agentName: params.agentName,
      toolName: params.toolName,
      actionSummary: exec.ok
        ? `Executed ${params.toolName} via DevBridge`
        : `Failed ${params.toolName}`,
      inputSummary: JSON.stringify(params.args),
      resultSummary: exec.ok ? "Success" : exec.error ?? "Failed",
      approvedByUser: approval ? true : null,
      status: exec.ok ? "Success" : "Failed",
    });

    return exec;
  }
}
