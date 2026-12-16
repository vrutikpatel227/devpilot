"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import {
  ApprovalRequest,
  AuditLogEntry,
  ChatAttachment,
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
  API_BASE_URL,
  apiFetch,
  BackendHealth,
  fetchBackendHealth,
  getAuthToken,
  setAuthToken,
} from "@/lib/api";

export interface LiveAgentActivity {
  seq?: number;
  agentId: string;
  agentName: string;
  role: string;
  status: "Idle" | "Working" | "Waiting Approval" | "Completed" | "Failed";
  currentTask: string;
  projectId?: string;
  startedAt: string;
  updatedAt: string;
  outputSummary?: string;
}

export interface ChatSession {
  id: string;
  projectId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

const CHAT_STORAGE_KEY = "devpilot_chat_sessions_v1";

export interface LiveEventItem {
  type: string;
  payload: unknown;
  timestamp: string;
}

export interface LiveTerminalEntry {
  id: string;
  projectId: string;
  command: string;
  cwd: string;
  exitCode: number;
  output: unknown;
  timestamp: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  signedIn: boolean;
}

const DEFAULT_FALLBACK_PROJECT: Project = {
  id: "proj-empty",
  name: "No Project Yet",
  description: "Sign in and create your first project.",
  workspacePath: "C:\\devpilot-workspace",
  repositoryUrl: "",
  branch: "devpilot/init",
  framework: "Next.js + TypeScript",
  databaseProvider: "Neon PostgreSQL",
  status: "Idle",
  healthScore: 100,
  lastActive: new Date().toISOString(),
  devBridgeConnected: false,
  techStack: [],
};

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
  }) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  agents: SpecialistAgent[];
  toggleAgent: (id: string) => Promise<void>;
  tasks: DevTask[];
  updateTaskStatus: (id: string, status: TaskStatus) => void;
  deleteTask: (id: string) => Promise<void>;
  approvals: ApprovalRequest[];
  decideApproval: (id: string, decision: "Approved" | "Rejected") => Promise<void>;
  deleteApproval: (id: string) => Promise<void>;
  chatMessages: ChatMessage[];
  chatSessions: ChatSession[];
  activeChatId: string | null;
  createNewChat: () => void;
  selectChat: (id: string) => void;
  deleteChat: (id: string) => void;
  clearAllChats: () => void;
  sendChatMessage: (content: string, attachments?: ChatAttachment[]) => Promise<void>;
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
  mockUser: AuthUser;
  authLoading: boolean;
  loginUser: (email: string, password: string) => Promise<void>;
  registerUser: (name: string, email: string, password: string) => Promise<void>;
  logoutUser: () => void;
  deleteAccount: () => Promise<void>;
  backendHealth: BackendHealth | null;
  refreshData: () => Promise<void>;
  liveAgents: LiveAgentActivity[];
  liveEvents: LiveEventItem[];
  liveTerminalEntries: LiveTerminalEntry[];
  sseConnected: boolean;
}

const DevPilotContext = createContext<DevPilotContextValue | null>(null);

export function DevPilotProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>("");
  const [agents, setAgents] = useState<SpecialistAgent[]>([]);
  const [tasks, setTasks] = useState<DevTask[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [isOrchestrating, setIsOrchestrating] = useState(false);
  const [testSuites, setTestSuites] = useState<TestSuite[]>([]);
  const [errors, setErrors] = useState<ErrorReport[]>([]);
  const [deployments, setDeployments] = useState<DeploymentRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [mockUser, setMockUser] = useState<AuthUser>({
    id: "",
    name: "Guest",
    email: "Not signed in",
    signedIn: false,
  });
  const [authLoading, setAuthLoading] = useState(true);
  const [backendHealth, setBackendHealth] = useState<BackendHealth | null>(null);
  const [liveAgents, setLiveAgents] = useState<LiveAgentActivity[]>([]);
  const [liveEvents, setLiveEvents] = useState<LiveEventItem[]>([]);
  const [liveTerminalEntries, setLiveTerminalEntries] = useState<LiveTerminalEntry[]>([]);
  const [sseConnected, setSseConnected] = useState(false);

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

  const pushToast = useCallback((toast: Omit<ToastItem, "id">) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const health = await fetchBackendHealth();
      if (health) setBackendHealth(health);
      if (!health?.ok) return;

      const token = getAuthToken();
      if (!token) {
        setMockUser({ id: "", name: "Guest", email: "Not signed in", signedIn: false });
        return;
      }

      try {
        const me = await apiFetch<{
          user: { id: string; email: string; name: string };
        }>("/api/auth/me");
        setMockUser({
          id: me.user.id,
          name: me.user.name,
          email: me.user.email,
          signedIn: true,
        });
      } catch {
        setAuthToken(null);
        setMockUser({ id: "", name: "Guest", email: "Not signed in", signedIn: false });
        return;
      }

      const [projRes, agentRes, taskRes, aprRes, logRes] = await Promise.all([
        apiFetch<{ projects: Project[] }>("/api/projects"),
        apiFetch<{ agents: SpecialistAgent[] }>("/api/agents"),
        apiFetch<{ tasks: DevTask[] }>("/api/tasks"),
        apiFetch<{ approvals: ApprovalRequest[] }>("/api/approvals"),
        apiFetch<{ logs: AuditLogEntry[] }>("/api/audit-logs"),
      ]);

      setProjects(projRes.projects);
      if (projRes.projects.length > 0) {
        setActiveProjectId((prev) =>
          projRes.projects.some((p) => p.id === prev)
            ? prev
            : projRes.projects[0].id
        );
      }
      setAgents(
        agentRes.agents.map((a) => ({
          ...a,
          avgDuration: a.avgDuration || "—",
        }))
      );
      setTasks(taskRes.tasks);
      setApprovals(aprRes.approvals);
      setAuditLogs(logRes.logs);
    } catch {
      // Backend unreachable or unauthorized
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Real-time SSE subscription for zero-refresh live updates
  useEffect(() => {
    if (!mockUser.signedIn) return;
    const es = new EventSource(`${API_BASE_URL}/api/events`);
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    es.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as LiveEventItem;
        if (parsed.type === "snapshot") {
          const snap = parsed.payload as {
            agents?: LiveAgentActivity[];
            recentEvents?: LiveEventItem[];
          };
          if (snap.agents) setLiveAgents(snap.agents);
          if (snap.recentEvents) setLiveEvents(snap.recentEvents);
          return;
        }

        setLiveEvents((prev) => [parsed, ...prev].slice(0, 40));

        if (parsed.type === "agent_update") {
          const act = parsed.payload as LiveAgentActivity;
          setLiveAgents((prev) => {
            const idx = prev.findIndex((a) => a.agentId === act.agentId);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = act;
              return next;
            }
            return [act, ...prev];
          });
        } else if (parsed.type === "project_update") {
          const proj = parsed.payload as Project;
          setProjects((prev) => {
            const exists = prev.some((p) => p.id === proj.id);
            return exists
              ? prev.map((p) => (p.id === proj.id ? proj : p))
              : [proj, ...prev];
          });
          setActiveProjectId(proj.id);
          pushToast({
            title: `Workspace switched: ${proj.name}`,
            description: proj.workspacePath,
            variant: "info",
          });
        } else if (parsed.type === "task_update") {
          const task = parsed.payload as DevTask;
          setTasks((prev) => {
            const exists = prev.some((t) => t.id === task.id);
            return exists
              ? prev.map((t) => (t.id === task.id ? task : t))
              : [task, ...prev];
          });
        } else if (parsed.type === "approval_update") {
          const apr = parsed.payload as ApprovalRequest;
          setApprovals((prev) => {
            const exists = prev.some((a) => a.id === apr.id);
            return exists
              ? prev.map((a) => (a.id === apr.id ? apr : a))
              : [apr, ...prev];
          });
        } else if (parsed.type === "audit_log") {
          const log = parsed.payload as AuditLogEntry;
          setAuditLogs((prev) => [log, ...prev].slice(0, 100));
        } else if (parsed.type === "terminal_output") {
          const term = parsed.payload as LiveTerminalEntry;
          setLiveTerminalEntries((prev) => [term, ...prev]);
        } else if (parsed.type === "test_update") {
          const suite = parsed.payload as TestSuite;
          setTestSuites((prev) => [suite, ...prev]);
        } else if (parsed.type === "debug_update") {
          const err = parsed.payload as ErrorReport;
          setErrors((prev) => [err, ...prev]);
        } else if (parsed.type === "deployment_update") {
          const dep = parsed.payload as DeploymentRecord;
          setDeployments((prev) => [dep, ...prev]);
        }
      } catch {
        // Ignore malformed SSE frame
      }
    };
    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [mockUser.signedIn, pushToast]);

  const activeProject =
    projects.find((p) => p.id === activeProjectId) ??
    projects[0] ??
    DEFAULT_FALLBACK_PROJECT;

  function dismissToast(id: string) {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }

  function toggleTheme() {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }

  async function loginUser(email: string, password: string) {
    const res = await apiFetch<{
      user: { id: string; email: string; name: string };
      token: string;
    }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(res.token);
    setMockUser({
      id: res.user.id,
      email: res.user.email,
      name: res.user.name,
      signedIn: true,
    });
    pushToast({
      title: "Signed in",
      description: `Welcome back, ${res.user.name}`,
      variant: "success",
    });
    await refreshData();
  }

  async function registerUser(name: string, email: string, password: string) {
    const res = await apiFetch<{
      user: { id: string; email: string; name: string };
      token: string;
    }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    });
    setAuthToken(res.token);
    setMockUser({
      id: res.user.id,
      email: res.user.email,
      name: res.user.name,
      signedIn: true,
    });
    pushToast({
      title: "Account created",
      description: `Saved in Neon PostgreSQL for ${res.user.email}`,
      variant: "success",
    });
    await refreshData();
  }

  function logoutUser() {
    setAuthToken(null);
    setMockUser({ id: "", name: "Guest", email: "Not signed in", signedIn: false });
    setProjects([]);
    setTasks([]);
    setApprovals([]);
    setActiveChatId(null);
    setAuditLogs([]);
    pushToast({ title: "Logged out", variant: "info" });
  }

  async function deleteAccount() {
    await apiFetch<{ deleted: boolean }>("/api/auth/account", {
      method: "DELETE",
    });
    logoutUser();
    pushToast({
      title: "Account permanently deleted",
      description: "Removed user and all associated data from database.",
      variant: "warning",
    });
  }

  async function createProject(input: {
    name: string;
    description: string;
    framework: string;
    workspacePath: string;
    repositoryUrl: string;
    databaseProvider: Project["databaseProvider"];
  }) {
    const res = await apiFetch<{ project: Project }>("/api/projects", {
      method: "POST",
      body: JSON.stringify(input),
    });
    setProjects((prev) => [res.project, ...prev]);
    setActiveProjectId(res.project.id);
    pushToast({
      title: "Project created",
      description: `Saved ${res.project.name} to database.`,
      variant: "success",
    });
  }

  async function deleteProject(id: string) {
    await apiFetch<{ deleted: boolean }>(`/api/projects/${id}`, {
      method: "DELETE",
    });
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setTasks((prev) => prev.filter((t) => t.projectId !== id));
    setApprovals((prev) => prev.filter((a) => a.projectId !== id));
    pushToast({
      title: "Project deleted from database",
      variant: "warning",
    });
  }

  async function toggleAgent(id: string) {
    const target = agents.find((a) => a.id === id);
    if (!target) return;
    const res = await apiFetch<{ agent: SpecialistAgent }>(`/api/agents/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled: !target.enabled }),
    });
    setAgents((prev) => prev.map((a) => (a.id === id ? { ...a, ...res.agent } : a)));
    pushToast({ title: "Agent status updated", variant: "info" });
  }

  function updateTaskStatus(id: string, status: TaskStatus) {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? {
              ...t,
              status,
              completionTime:
                status === "Completed" ? new Date().toISOString() : t.completionTime,
            }
          : t
      )
    );
  }

  async function deleteTask(id: string) {
    await apiFetch<{ deleted: boolean }>(`/api/tasks/${id}`, {
      method: "DELETE",
    });
    setTasks((prev) => prev.filter((t) => t.id !== id));
    pushToast({ title: `Task ${id} deleted from database`, variant: "warning" });
  }

  async function decideApproval(id: string, decision: "Approved" | "Rejected") {
    const res = await apiFetch<{
      approval: ApprovalRequest;
      executionResult?: { ok: boolean; error?: string } | null;
    }>(`/api/approvals/${id}/decide`, {
      method: "POST",
      body: JSON.stringify({ decision }),
    });
    setApprovals((prev) => prev.map((a) => (a.id === id ? res.approval : a)));
    if (decision === "Approved" && res.executionResult) {
      pushToast({
        title: res.executionResult.ok
          ? "Approved & Executed via DevBridge"
          : "Approved, but execution failed",
        description: res.executionResult.ok
          ? res.approval.title
          : res.executionResult.error,
        variant: res.executionResult.ok ? "success" : "error",
      });
    } else {
      pushToast({
        title: `SafeGuard ${decision}`,
        description: res.approval.title,
        variant: decision === "Approved" ? "success" : "warning",
      });
    }
    await refreshData();
  }

  async function deleteApproval(id: string) {
    await apiFetch<{ deleted: boolean }>(`/api/approvals/${id}`, {
      method: "DELETE",
    });
    setApprovals((prev) => prev.filter((a) => a.id !== id));
    pushToast({ title: "Approval record deleted", variant: "warning" });
  }

  // Load & persist chat sessions in localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatSession[];
        if (Array.isArray(parsed)) {
          setChatSessions(parsed);
          if (parsed.length > 0) setActiveChatId(parsed[0].id);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatSessions));
    } catch {
      // Ignore storage errors
    }
  }, [chatSessions]);

  const activeSession =
    chatSessions.find((s) => s.id === activeChatId) ?? null;
  const chatMessages = activeSession?.messages ?? [];

  function createNewChat() {
    const newId = `chat-${Date.now()}`;
    const session: ChatSession = {
      id: newId,
      projectId: activeProject.id,
      title: "New Chat",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      messages: [],
    };
    setChatSessions((prev) => [session, ...prev]);
    setActiveChatId(newId);
  }

  function selectChat(id: string) {
    setActiveChatId(id);
  }

  function deleteChat(id: string) {
    setChatSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (activeChatId === id) {
        setActiveChatId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
    pushToast({ title: "Chat deleted", variant: "info" });
  }

  function clearAllChats() {
    setChatSessions((prev) => prev.filter((s) => s.projectId !== activeProject.id));
    setActiveChatId(null);
    pushToast({ title: "Project chats cleared", variant: "info" });
  }

  async function sendChatMessage(content: string, attachments: ChatAttachment[] = []) {
    const trimmed = content.trim();
    if ((!trimmed && attachments.length === 0) || isOrchestrating) return;
    const effectiveMessage =
      trimmed ||
      `Analyze the attached ${attachments.map((a) => a.name).join(", ")} and tell me what to fix or improve.`;

    let sessionId = activeChatId;
    if (!sessionId || !chatSessions.some((s) => s.id === sessionId)) {
      sessionId = `chat-${Date.now()}`;
      const newSession: ChatSession = {
        id: sessionId,
        projectId: activeProject.id,
        title: effectiveMessage.slice(0, 38),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        messages: [],
      };
      setChatSessions((prev) => [newSession, ...prev]);
      setActiveChatId(sessionId);
    }

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      projectId: activeProject.id,
      role: "user",
      content: effectiveMessage,
      timestamp: new Date().toISOString(),
      attachments: attachments.length > 0 ? attachments : undefined,
    };

    const currentHistory = (
      chatSessions.find((s) => s.id === sessionId)?.messages ?? []
    )
      .slice(-6)
      .map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.content }));

    setChatSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              title: s.messages.length === 0 ? trimmed.slice(0, 38) : s.title,
              updatedAt: new Date().toISOString(),
              messages: [...s.messages, userMsg],
            }
          : s
      )
    );
    setIsOrchestrating(true);

    try {
      const res = await apiFetch<{
        reply: string;
        usedExternalLLM: boolean;
        provider?: string;
        model?: string;
        approval?: ApprovalRequest;
        tasks?: DevTask[];
      }>("/api/workspace/chat", {
        method: "POST",
        body: JSON.stringify({
          projectId: activeProject.id,
          message: effectiveMessage,
          history: currentHistory,
          attachments: attachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            kind: a.kind,
            dataUrl: a.dataUrl,
            textContent: a.textContent,
          })),
        }),
      });

      if (res.tasks && res.tasks.length > 0) {
        setTasks((prev) => [...res.tasks!, ...prev]);
      }
      if (res.approval) {
        setApprovals((prev) =>
          prev.some((a) => a.id === res.approval!.id) ? prev : [res.approval!, ...prev]
        );
      }

      const reply: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        projectId: activeProject.id,
        role: "orchestrator",
        content: res.reply,
        timestamp: new Date().toISOString(),
        isSimulated: false,
        approvalId: res.approval?.id,
        planSteps: res.tasks?.map((t, idx) => ({
          step: idx + 1,
          agent: t.assignedAgent,
          summary: t.title,
          status: t.status,
        })),
      };
      setChatSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                updatedAt: new Date().toISOString(),
                messages: [...s.messages, reply],
              }
            : s
        )
      );
    } catch (err) {
      pushToast({
        title: "Workspace chat failed",
        description: err instanceof Error ? err.message : "Check backend connection.",
        variant: "error",
      });
    } finally {
      setIsOrchestrating(false);
    }
  }

  function runTestSuite(id: string) {
    setTestSuites((prev) =>
      prev.map((s) => (s.id === id ? { ...s, status: "Running" } : s))
    );
  }

  function triggerPreviewDeploy() {
    pushToast({
      title: "Use Render / Vercel",
      description: "Deployments are managed via your connected hosting provider.",
      variant: "info",
    });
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
        deleteProject,
        agents,
        toggleAgent,
        tasks,
        updateTaskStatus,
        deleteTask,
        approvals,
        decideApproval,
        deleteApproval,
        chatMessages,
        chatSessions,
        activeChatId,
        createNewChat,
        selectChat,
        deleteChat,
        clearAllChats,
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
        authLoading,
        loginUser,
        registerUser,
        logoutUser,
        deleteAccount,
        backendHealth,
        refreshData,
        liveAgents,
        liveEvents,
        liveTerminalEntries,
        sseConnected,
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
