import { DataStore } from "../db/store";
import { TaskRecord } from "../types/domain";
import { LLMAdapter } from "../services/llm-adapter";
import { RunLogService } from "../services/runlog";
import { liveBus } from "../services/event-bus";

interface PlannedStep {
  agent: string;
  title: string;
  description: string;
  approvalRequired: boolean;
}

export class DevPilotOrchestrator {
  constructor(
    private readonly store: DataStore,
    private readonly llm: LLMAdapter,
    private readonly runLog: RunLogService
  ) {}

  selectSpecialistsForRequest(request: string): PlannedStep[] {
    const q = request.toLowerCase();
    const steps: PlannedStep[] = [
      {
        agent: "ProjectPlanner Agent",
        title: "Analyze requirements & scope",
        description: `Break down request: "${request.slice(0, 120)}"`,
        approvalRequired: false,
      },
    ];

    if (q.includes("new") || q.includes("build") || q.includes("create") || q.includes("architect")) {
      steps.push({
        agent: "CodeArchitect Agent",
        title: "Design module & API architecture",
        description: "Define folder boundaries, contracts, and dependencies.",
        approvalRequired: false,
      });
    }

    if (q.includes("ui") || q.includes("frontend") || q.includes("website") || q.includes("react") || q.includes("next")) {
      steps.push({
        agent: "Frontend Development Agent",
        title: "Implement responsive UI components",
        description: "Build accessible components with loading, empty, and error states.",
        approvalRequired: true,
      });
    }

    if (q.includes("api") || q.includes("backend") || q.includes("auth") || q.includes("server")) {
      steps.push({
        agent: "Backend Development Agent",
        title: "Implement server routes & validation",
        description: "Build validated API handlers and auth checks.",
        approvalRequired: true,
      });
    }

    if (q.includes("database") || q.includes("supabase") || q.includes("neon") || q.includes("schema") || q.includes("sql")) {
      steps.push({
        agent: "Database Agent",
        title: "Design schema & migrations",
        description: "Prepare PostgreSQL tables, indexes, and RLS policies.",
        approvalRequired: true,
      });
    }

    if (q.includes("error") || q.includes("bug") || q.includes("fix") || q.includes("debug")) {
      steps.push({
        agent: "Debugger Agent",
        title: "Investigate stack trace & root cause",
        description: "Inspect relevant files and logs before proposing a fix.",
        approvalRequired: false,
      });
    }

    if (q.includes("test") || q.includes("qa") || q.includes("verify")) {
      steps.push({
        agent: "Testing and QA Agent",
        title: "Run test suites & verify assertions",
        description: "Execute unit/integration tests and report real results.",
        approvalRequired: true,
      });
    }

    if (q.includes("deploy") || q.includes("production") || q.includes("vercel") || q.includes("render")) {
      steps.push({
        agent: "Deployment and DevOps Agent",
        title: "Prepare production build & deployment",
        description: "Validate environment and request explicit deployment approval.",
        approvalRequired: true,
      });
    }

    if (steps.length === 1) {
      steps.push({
        agent: "Repository Analysis Agent",
        title: "Inspect project structure & dependencies",
        description: "Read-only inspection of current project state.",
        approvalRequired: false,
      });
    }

    return steps;
  }

  async createPlan(params: {
    userId: string;
    projectId: string;
    request: string;
  }) {
    let targetProjectId = params.projectId;
    let project = await this.store.getProject(targetProjectId);

    if (!project) {
      const userProjects = await this.store.listProjects(params.userId);
      if (userProjects.length > 0) {
        project = userProjects[0];
        targetProjectId = project.id;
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
        targetProjectId = project.id;
      }
    }

    const startedAt = new Date().toISOString();
    liveBus.setAgentActivity({
      agentId: "agent-orchestrator",
      agentName: "DevPilot Orchestrator",
      role: "Main Development Coordinator",
      status: "Working",
      currentTask: `Analyzing & planning: "${params.request.slice(0, 80)}"`,
      projectId: targetProjectId,
      startedAt,
    });

    const selected = this.selectSpecialistsForRequest(params.request);

    const llmOutcome = await this.llm.complete(
      "You are DevPilot Orchestrator. Summarize a concise, verifiable software engineering plan.",
      params.request
    );

    const createdTasks: TaskRecord[] = [];
    let prevId: string | undefined;

    for (let i = 0; i < selected.length; i++) {
      const s = selected[i];
      const task: TaskRecord = {
        id: `TSK-${Date.now().toString(36).toUpperCase()}-${i + 1}`,
        projectId: targetProjectId,
        userId: params.userId,
        parentTaskId: prevId,
        title: s.title,
        description: s.description,
        userRequest: params.request,
        assignedAgent: s.agent,
        dependencies: prevId ? [prevId] : [],
        status: i === 0 ? "Completed" : s.approvalRequired ? "Waiting for Approval" : "Pending",
        approvalRequired: s.approvalRequired,
        priority: "High",
        startTime: new Date().toISOString(),
        completionTime: i === 0 ? new Date().toISOString() : undefined,
        output:
          i === 0
            ? `Selected ${selected.length} specialist agent(s) for ${project?.name ?? params.projectId}.`
            : undefined,
      };
      await this.store.saveTask(task);
      liveBus.emit("task_update", task);
      createdTasks.push(task);
      prevId = task.id;
    }

    liveBus.setAgentActivity({
      agentId: "agent-planner",
      agentName: "ProjectPlanner Agent",
      role: "Requirements & Milestones",
      status: "Completed",
      currentTask: `Planned ${createdTasks.length} tasks for ${project?.name ?? targetProjectId}`,
      projectId: targetProjectId,
      startedAt,
      outputSummary: createdTasks.map((t) => `${t.assignedAgent}: ${t.title}`).join(" | "),
    });

    liveBus.setAgentActivity({
      agentId: "agent-orchestrator",
      agentName: "DevPilot Orchestrator",
      role: "Main Development Coordinator",
      status: "Completed",
      currentTask: `Delegated ${createdTasks.length} specialist tasks`,
      projectId: targetProjectId,
      startedAt,
      outputSummary: `Active specialists: ${selected.map((s) => s.agent).join(", ")}`,
    });

    await this.runLog.record({
      userId: params.userId,
      projectId: targetProjectId,
      projectName: project?.name ?? targetProjectId,
      agentName: "DevPilot Orchestrator",
      toolName: "devpilot_create_plan",
      actionSummary: `Planned ${createdTasks.length} task(s) for user request`,
      inputSummary: params.request.slice(0, 120),
      resultSummary: `Created tasks: ${createdTasks.map((t) => t.id).join(", ")}`,
      approvedByUser: null,
      status: "Success",
    });

    return {
      projectId: targetProjectId,
      usedExternalLLM: llmOutcome.usedExternalModel,
      llmNote: llmOutcome.usedExternalModel
        ? llmOutcome.text
        : llmOutcome.error,
      tasks: createdTasks,
    };
  }

  explainError(params: {
    errorMessage: string;
    language: "en" | "hinglish";
  }) {
    const msg = params.errorMessage.trim();
    if (params.language === "hinglish") {
      return {
        why: `YE KYUN HUA: "${msg.slice(0, 120)}" error tab aata hai jab code expected input/config ya permission boundary match nahi karta.`,
        consequences: "Affected module ya build step ruk sakta hai jab tak root cause fix na ho.",
        suggestedFix: "Stack trace ki exact line inspect karein, inputs/env variables verify karein, aur fix ke baad tests re-run karein.",
      };
    }
    return {
      why: `WHY IT HAPPENED: "${msg.slice(0, 120)}" occurred because an expected input, configuration, or runtime invariant failed.`,
      consequences: "Dependent tasks or builds may fail until the underlying root cause is resolved.",
      suggestedFix: "Inspect the failing file and line, verify inputs and environment configuration, and re-run verification checks.",
    };
  }
}
