"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import {
  ApprovalRequest,
  AuditLogEntry,
  ChatMessage,
  DeploymentRecord,
  DevTask,
  ErrorReport,
  Project,
  SpecialistAgent,
  TaskStatus,
  TestSuite,
  ToastItem,
} from "@/types/devpilot";
import {
  MOCK_AGENTS,
  MOCK_APPROVALS,
  MOCK_AUDIT_LOGS,
  MOCK_CHAT_MESSAGES,
  MOCK_DEPLOYMENTS,
  MOCK_ERRORS,
  MOCK_PROJECTS,
  MOCK_TASKS,
  MOCK_TEST_SUITES,
} from "@/data/mock-data";
import { apiFetch, BackendHealth, fetchBackendHealth } from "@/lib/api";

interface DevPilotContextValue {
  theme: "dark" | "light";
  toggleTheme: () => void;
  projects: Project[];
  activeProject: Project;
  setActiveProjectId: (id: string) => void;
  createProject: (input: {
    name: string;
    description: string;
    framework: string;
    workspacePath: string;
    repositoryUrl: string;
    databaseProvider: Project["databaseProvider"];
  }) => void;
  agents: SpecialistAgent[];
  toggleAgent: (id: string) => void;
  tasks: DevTask[];
  updateTaskStatus: (id: string, status: TaskStatus) => void;
  approvals: ApprovalRequest[];
  decideApproval: (id: string, decision: "Approved" | "Rejected") => void;
  chatMessages: ChatMessage[];
  sendChatMessage: (content: string) => void;
  isOrchestrating: boolean;
  testSuites: TestSuite[];
  runTestSuite: (id: string) => void;
  errors: ErrorReport[];
  deployments: DeploymentRecord[];
  triggerPreviewDeploy: () => void;
  auditLogs: AuditLogEntry[];
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
  mockUser: { name: string; email: string; signedIn: boolean };
  signInMockUser: (email: string, name?: string) => void;
  signOutMockUser: () => void;
  backendHealth: BackendHealth | null;
}

const DevPilotContext = createContext<DevPilotContextValue | null>(null);

export function DevPilotProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [projects, setProjects] = useState<Project[]>(MOCK_PROJECTS);
  const [activeProjectId, setActiveProjectId] = useState<string>(MOCK_PROJECTS[0].id);
  const [agents, setAgents] = useState<SpecialistAgent[]>(MOCK_AGENTS);
  const [tasks, setTasks] = useState<DevTask[]>(MOCK_TASKS);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>(MOCK_APPROVALS);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(MOCK_CHAT_MESSAGES);
  const [isOrchestrating, setIsOrchestrating] = useState(false);
  const [testSuites, setTestSuites] = useState<TestSuite[]>(MOCK_TEST_SUITES);
  const [errors] = useState<ErrorReport[]>(MOCK_ERRORS);
  const [deployments, setDeployments] = useState<DeploymentRecord[]>(MOCK_DEPLOYMENTS);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(MOCK_AUDIT_LOGS);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [mockUser, setMockUser] = useState({
    name: "Vrutik Patel",
    email: "vrutik@devpilot.dev",
    signedIn: true,
  });
  const [backendHealth, setBackendHealth] = useState<BackendHealth | null>(null);

  useEffect(() => {
    fetchBackendHealth().then((h) => {
      if (h) setBackendHealth(h);
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "light") {
      root.classList.remove("dark");
      root.classList.add("light");
    } else {
      root.classList.remove("light");
      root.classList.add("dark");
    }
  }, [theme]);

  const activeProject =
    projects.find((p) => p.id === activeProjectId) ?? projects[0];

  function pushToast(toast: Omit<ToastItem, "id">) {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }

  function dismissToast(id: string) {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }

  function toggleTheme() {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }

  function createProject(input: {
    name: string;
    description: string;
    framework: string;
    workspacePath: string;
    repositoryUrl: string;
    databaseProvider: Project["databaseProvider"];
  }) {
    const newProj: Project = {
      id: `proj-${Date.now().toString(36)}`,
      name: input.name,
      description: input.description || "New DevPilot-managed software project.",
      workspacePath: input.workspacePath || `C:\\devpilot-workspace\\${input.name.toLowerCase().replace(/\s+/g, "-")}`,
      repositoryUrl: input.repositoryUrl || "Not connected",
      branch: "devpilot/init",
      framework: input.framework || "Next.js + TypeScript",
      databaseProvider: input.databaseProvider,
      status: "Idle",
      healthScore: 100,
      lastActive: new Date().toISOString(),
      devBridgeConnected: true,
      techStack: [input.framework || "TypeScript", input.databaseProvider.split(" ")[0]],
    };
    setProjects((prev) => [newProj, ...prev]);
    setActiveProjectId(newProj.id);
    pushToast({
      title: "Project created (Mock)",
      description: `Switched active workspace to ${newProj.name}.`,
      variant: "success",
    });
  }

  function toggleAgent(id: string) {
    setAgents((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const nextEnabled = !a.enabled;
        return {
          ...a,
          enabled: nextEnabled,
          status: nextEnabled ? "Idle" : "Disabled",
        };
      })
    );
    pushToast({
      title: "Agent status updated (Mock)",
      variant: "info",
    });
  }

  function updateTaskStatus(id: string, status: TaskStatus) {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? {
              ...t,
              status,
              completionTime: status === "Completed" ? new Date().toISOString() : t.completionTime,
            }
          : t
      )
    );
    pushToast({
      title: `Task ${id} → ${status} (Mock)`,
      variant: status === "Failed" || status === "Cancelled" ? "warning" : "info",
    });
  }

  function decideApproval(id: string, decision: "Approved" | "Rejected") {
    const target = approvals.find((a) => a.id === id);
    setApprovals((prev) =>
      prev.map((a) =>
        a.id === id ? { ...a, status: decision, decidedAt: new Date().toISOString() } : a
      )
    );
    if (target) {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === target.taskId
            ? {
                ...t,
                status: decision === "Approved" ? "Completed" : "Cancelled",
                completionTime: new Date().toISOString(),
                output:
                  decision === "Approved"
                    ? "Simulated SafeGuard approval granted; action logged."
                    : "Rejected by user in SafeGuard.",
              }
            : t
        )
      );
      setAuditLogs((prev) => [
        {
          id: `AUD-${Math.floor(706 + Math.random() * 200)}`,
          projectId: target.projectId,
          projectName: target.projectName,
          agentName: "SafeGuard Agent",
          toolName:
            decision === "Approved" ? "devpilot_approve_action" : "devpilot_reject_action",
          actionSummary: `${decision}: ${target.title}`,
          inputSummary: `approvalId=${target.id} (Simulated Phase 1)`,
          resultSummary:
            decision === "Approved"
              ? "Marked approved in mock UI"
              : "Operation cancelled before execution",
          approvedByUser: decision === "Approved",
          secretsMasked: true,
          timestamp: new Date().toISOString(),
          status: decision === "Approved" ? "Success" : "Blocked",
        },
        ...prev,
      ]);
    }
    pushToast({
      title: `SafeGuard ${decision} (Simulated)`,
      description: target ? target.title : id,
      variant: decision === "Approved" ? "success" : "warning",
    });
  }

  function sendChatMessage(content: string) {
    const trimmed = content.trim();
    if (!trimmed || isOrchestrating) return;

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      projectId: activeProject.id,
      role: "user",
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setIsOrchestrating(true);

    setTimeout(async () => {
      try {
        if (backendHealth?.ok) {
          const res = await apiFetch<{
            usedExternalLLM: boolean;
            llmNote?: string;
            tasks: DevTask[];
          }>("/api/orchestrator/plan", {
            method: "POST",
            body: JSON.stringify({
              projectId: activeProject.id,
              request: trimmed,
            }),
          });
          const reply: ChatMessage = {
            id: `msg-${Date.now() + 1}`,
            projectId: activeProject.id,
            role: "orchestrator",
            content: res.usedExternalLLM
              ? res.llmNote || `Planned ${res.tasks.length} task(s) via DevPilot backend.`
              : `**DevPilot Backend Plan** for **${activeProject.name}** (${res.llmNote ?? "local intent routing"}):`,
            timestamp: new Date().toISOString(),
            isSimulated: false,
            planSteps: res.tasks.map((t, idx) => ({
              step: idx + 1,
              agent: t.assignedAgent,
              summary: t.title,
              status: t.status,
            })),
          };
          setChatMessages((prev) => [...prev, reply]);
          setIsOrchestrating(false);
          return;
        }
      } catch {
        // Fall through to offline notice
      }

      const reply: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        projectId: activeProject.id,
        role: "orchestrator",
        content: `**Offline Preview Plan** for **${activeProject.name}**:\n\nI understood your request: *"${trimmed}"*. Start the DevPilot backend on \`localhost:4100\` to execute live orchestration and SafeGuard approvals.`,
        timestamp: new Date().toISOString(),
        isSimulated: true,
        planSteps: [
          {
            step: 1,
            agent: "ProjectPlanner Agent",
            summary: "Break down request into scoped tasks and verify dependencies",
            status: "Completed",
          },
          {
            step: 2,
            agent: "CodeArchitect Agent",
            summary: `Validate module boundaries for ${activeProject.framework}`,
            status: "In Progress",
          },
          {
            step: 3,
            agent: "SafeGuard Agent",
            summary: "Gate any workspace writes or terminal commands for your approval",
            status: "Waiting for Approval",
          },
        ],
      };
      setChatMessages((prev) => [...prev, reply]);
      setIsOrchestrating(false);
    }, 350);
  }

  function runTestSuite(id: string) {
    setTestSuites((prev) =>
      prev.map((s) => (s.id === id ? { ...s, status: "Running" } : s))
    );
    setTimeout(() => {
      setTestSuites((prev) =>
        prev.map((s) =>
          s.id === id
            ? {
                ...s,
                status: "Passed",
                passed: s.total,
                failed: 0,
                lastRun: new Date().toISOString(),
              }
            : s
        )
      );
      pushToast({
        title: "Simulated test run complete",
        description: "All assertions passed in Phase 1 mock runner.",
        variant: "success",
      });
    }, 800);
  }

  function triggerPreviewDeploy() {
    const newDep: DeploymentRecord = {
      id: `dep-${Date.now().toString(36)}`,
      projectId: activeProject.id,
      provider: "Vercel",
      environment: "Preview",
      branch: activeProject.branch,
      commitHash: "a1b2c3d",
      status: "Ready",
      url: `https://${activeProject.name.toLowerCase().replace(/\s+/g, "-")}-preview.vercel.app`,
      createdAt: new Date().toISOString(),
      duration: "41s (Simulated)",
      logs: [
        "[Mock] Preparing preview build...",
        "[Mock] Validating environment configuration...",
        "[Mock] Preview ready (no real deployment executed in Phase 1).",
      ],
    };
    setDeployments((prev) => [newDep, ...prev]);
    pushToast({
      title: "Simulated preview created",
      description: "Phase 1 mock mode — no real Vercel deployment was triggered.",
      variant: "info",
    });
  }

  function signInMockUser(email: string, name?: string) {
    setMockUser({
      email,
      name: name || email.split("@")[0],
      signedIn: true,
    });
    pushToast({
      title: "Signed in (Phase 1 Mock Auth)",
      description: `Welcome, ${name || email}`,
      variant: "success",
    });
  }

  function signOutMockUser() {
    setMockUser((prev) => ({ ...prev, signedIn: false }));
    pushToast({ title: "Signed out (Mock)", variant: "info" });
  }

  return (
    <DevPilotContext.Provider
      value={{
        theme,
        toggleTheme,
        projects,
        activeProject,
        setActiveProjectId,
        createProject,
        agents,
        toggleAgent,
        tasks,
        updateTaskStatus,
        approvals,
        decideApproval,
        chatMessages,
        sendChatMessage,
        isOrchestrating,
        testSuites,
        runTestSuite,
        errors,
        deployments,
        triggerPreviewDeploy,
        auditLogs,
        toasts,
        pushToast,
        dismissToast,
        mockUser,
        signInMockUser,
        signOutMockUser,
        backendHealth,
      }}
    >
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </DevPilotContext.Provider>
  );
}

export function useDevPilot() {
  const ctx = useContext(DevPilotContext);
  if (!ctx) throw new Error("useDevPilot must be used within DevPilotProvider");
  return ctx;
}
