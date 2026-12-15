"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import {
  Badge,
  Button,
  Card,
  TaskStatusBadge,
} from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { formatRelativeTime } from "@/lib/utils";

const QUICK_PROMPTS = [
  "Create a file hello.txt with content Hello from DevPilot AI",
  "List files in my workspace and summarize the architecture",
  "Create a 5-step plan to add user authentication and tests",
  "Explain how to fix a 500 error in an Express API route",
];

export default function AgentWorkspacePage() {
  const {
    activeProject,
    chatMessages,
    chatSessions,
    activeChatId,
    createNewChat,
    selectChat,
    deleteChat,
    clearAllChats,
    sendChatMessage,
    isOrchestrating,
    agents,
    liveAgents,
    tasks,
    approvals,
    decideApproval,
    backendHealth,
    sseConnected,
  } = useDevPilot();
  const [input, setInput] = useState("");
  const [expandedTask, setExpandedTask] = useState<string | null>(null);

  const projectSessions = chatSessions.filter(
    (s) => s.projectId === activeProject.id
  );
  const projectTasks = tasks
    .filter((t) => t.projectId === activeProject.id)
    .slice(0, 6);
  const activeAgents =
    liveAgents.length > 0
      ? liveAgents.filter((a) => a.status === "Working" || a.status === "Waiting Approval")
      : agents
          .filter((a) => a.status === "Active" || a.status === "Waiting Approval")
          .map((a) => ({
            agentId: a.id,
            agentName: a.name,
            role: a.role,
            status: a.status,
            currentTask: a.currentTask || a.role,
          }));
  const pendingApprovals = approvals.filter((a) => a.status === "Pending");
  const bridgeConnected = Boolean(backendHealth?.devBridge?.connected);

  function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    if (!input.trim() || isOrchestrating) return;
    sendChatMessage(input);
    setInput("");
  }

  return (
    <AppShell>
      {/* Top Workspace Status Strip */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-panel px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="font-semibold text-foreground">{activeProject.name}</span>
          <Badge variant="outline" className="font-mono">
            {activeProject.workspacePath || "workspace"}
          </Badge>
          <Badge variant={bridgeConnected ? "success" : "warning"} dot>
            {bridgeConnected ? "DevBridge Live" : "DevBridge Offline"}
          </Badge>
          <Badge variant={sseConnected ? "accent" : "outline"} dot>
            {isOrchestrating
              ? "Thinking & Executing..."
              : sseConnected
              ? "Live Stream Active"
              : "Ready"}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Button size="sm" variant="secondary" onClick={createNewChat}>
            <MessageSquarePlus className="h-3.5 w-3.5" />
            New Chat
          </Button>
          {projectSessions.length > 0 && (
            <Button size="sm" variant="ghost" onClick={clearAllChats}>
              <Trash2 className="h-3.5 w-3.5" />
              Clear Chats
            </Button>
          )}
          <Link href="/connect" className="text-accent hover:underline">
            Connect AI / DevBridge →
          </Link>
        </div>
      </div>

      {/* Chat Sessions Bar (Switch or Delete individual chats) */}
      {projectSessions.length > 0 && (
        <div className="mb-4 flex items-center gap-2 overflow-x-auto pb-1">
          {projectSessions.map((session) => {
            const isActive = session.id === activeChatId;
            return (
              <div
                key={session.id}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                  isActive
                    ? "border-accent bg-accent/12 text-foreground"
                    : "border-border-subtle bg-panel text-secondary hover:text-foreground"
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectChat(session.id)}
                  className="max-w-[160px] truncate font-medium cursor-pointer"
                  title={session.title}
                >
                  {session.title || "New Chat"}
                </button>
                <button
                  type="button"
                  onClick={() => deleteChat(session.id)}
                  aria-label="Delete chat"
                  className="rounded p-0.5 text-muted hover:bg-error/15 hover:text-error cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Main Conversation & Composer */}
        <div className="flex min-h-[640px] min-w-0 flex-col justify-between rounded-xl border border-border-subtle bg-panel lg:col-span-8">
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            {chatMessages.length === 0 ? (
              <div className="flex h-full min-h-[340px] flex-col items-center justify-center text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 text-accent">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h2 className="text-base font-semibold text-foreground">
                  DevPilot AI Workspace — Chat &amp; Build Directly
                </h2>
                <p className="mt-1 max-w-md text-xs text-secondary">
                  Ask any question like ChatGPT, or tell DevPilot to create files, inspect
                  your workspace, run commands, or plan multi-agent builds.
                </p>
                <div className="mt-5 grid max-w-xl gap-2 sm:grid-cols-2">
                  {QUICK_PROMPTS.map((qp) => (
                    <button
                      key={qp}
                      type="button"
                      onClick={() => sendChatMessage(qp)}
                      className="rounded-lg border border-border-subtle bg-secondary-bg p-3 text-left text-xs text-secondary hover:border-border-strong hover:text-foreground cursor-pointer"
                    >
                      {qp}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chatMessages.map((msg) => {
                const linkedApproval = msg.approvalId
                  ? approvals.find((a) => a.id === msg.approvalId)
                  : undefined;

                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${
                      msg.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    {msg.role !== "user" && (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent">
                        <Bot className="h-4 w-4" />
                      </div>
                    )}

                    <div
                      className={`max-w-[85%] space-y-2.5 rounded-xl px-4 py-3 text-xs leading-relaxed ${
                        msg.role === "user"
                          ? "bg-accent text-accent-fg font-medium"
                          : "border border-border-subtle bg-secondary-bg text-foreground"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 text-[10px] opacity-75">
                        <span className="font-semibold uppercase tracking-wider">
                          {msg.role === "user" ? "You" : "DevPilot AI"}
                        </span>
                        <span>{formatRelativeTime(msg.timestamp)}</span>
                      </div>
                      <p className="whitespace-pre-wrap break-words">{msg.content}</p>

                      {msg.planSteps && msg.planSteps.length > 0 && (
                        <div className="space-y-1.5 rounded-lg border border-border-subtle bg-panel p-2.5">
                          {msg.planSteps.map((st) => (
                            <div
                              key={st.step}
                              className="flex items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono text-muted">
                                  0{st.step}
                                </span>
                                <span className="font-semibold text-foreground shrink-0">
                                  {st.agent}
                                </span>
                                <span className="text-secondary truncate">
                                  — {st.summary}
                                </span>
                              </div>
                              <TaskStatusBadge status={st.status} />
                            </div>
                          ))}
                        </div>
                      )}

                      {linkedApproval && (
                        <div className="rounded-lg border border-warning/40 bg-panel p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-foreground">
                              SafeGuard Approval: {linkedApproval.title}
                            </span>
                            <Badge
                              variant={
                                linkedApproval.status === "Approved"
                                  ? "success"
                                  : linkedApproval.status === "Rejected"
                                  ? "error"
                                  : "warning"
                              }
                            >
                              {linkedApproval.status}
                            </Badge>
                          </div>
                          {linkedApproval.commandOrDiffPreview && (
                            <pre className="max-h-32 overflow-auto rounded bg-background p-2 font-mono text-[11px] text-secondary">
                              {linkedApproval.commandOrDiffPreview}
                            </pre>
                          )}
                          {linkedApproval.status === "Pending" && (
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                onClick={() =>
                                  decideApproval(linkedApproval.id, "Approved")
                                }
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve &amp; Execute
                              </Button>
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() =>
                                  decideApproval(linkedApproval.id, "Rejected")
                                }
                              >
                                <X className="h-3.5 w-3.5" />
                                Reject
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {msg.role === "user" && (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-elevated text-secondary">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {isOrchestrating && (
              <div className="flex items-center gap-2 text-xs text-accent">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>DevPilot AI is thinking &amp; coordinating specialist agents...</span>
              </div>
            )}
          </div>

          {/* Composer */}
          <form
            onSubmit={handleSend}
            className="border-t border-border-subtle bg-secondary-bg/80 p-3.5"
          >
            <div className="rounded-xl border border-border-subtle bg-panel p-2.5 focus-within:border-accent">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Ask anything, or say: Create file app.js, List files, Run tests..."
                className="w-full resize-none bg-transparent text-xs text-foreground placeholder:text-muted focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2">
                <span className="text-[11px] text-muted">
                  Enter to send • Shift+Enter for new line
                </span>
                <Button
                  type="submit"
                  size="sm"
                  disabled={!input.trim() || isOrchestrating}
                  loading={isOrchestrating}
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </Button>
              </div>
            </div>
          </form>
        </div>

        {/* Contextual Right Panel */}
        <div className="min-w-0 space-y-4 lg:col-span-4">
          {/* Active Agents */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Active Agents
              </h2>
              <Link href="/live" className="text-[11px] text-accent hover:underline">
                Live View
              </Link>
            </div>
            {activeAgents.length === 0 ? (
              <p className="text-xs text-secondary">
                All 23 specialist agents are idle and ready for your prompt.
              </p>
            ) : (
              <div className="space-y-2">
                {activeAgents.map((agent) => (
                  <div
                    key={agent.agentId}
                    className="rounded-lg border border-border-subtle bg-secondary-bg p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{agent.agentName}</span>
                      <Badge
                        variant={agent.status === "Waiting Approval" ? "warning" : "accent"}
                        dot
                      >
                        {agent.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-secondary truncate">
                      {agent.currentTask}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Pending Approvals */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Pending Approvals ({pendingApprovals.length})
              </h2>
              <Link href="/approvals" className="text-[11px] text-accent hover:underline">
                Review All
              </Link>
            </div>
            {pendingApprovals.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-success">
                <ShieldCheck className="h-4 w-4" />
                <span>No pending approvals.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {pendingApprovals.slice(0, 3).map((apr) => (
                  <div
                    key={apr.id}
                    className="rounded-lg border border-warning/30 bg-warning/5 p-2.5 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] text-warning">{apr.id}</span>
                      <Badge variant="warning">Pending</Badge>
                    </div>
                    <p className="font-medium text-foreground">{apr.title}</p>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        onClick={() => decideApproval(apr.id, "Approved")}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => decideApproval(apr.id, "Rejected")}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Real Project Task Timeline */}
          <Card className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
              Recent Project Tasks
            </h2>
            {projectTasks.length === 0 ? (
              <p className="text-xs text-secondary">
                No tasks queued yet for {activeProject.name}. Send a prompt to start!
              </p>
            ) : (
              <div className="space-y-2">
                {projectTasks.map((t) => {
                  const isOpen = expandedTask === t.id;
                  return (
                    <div
                      key={t.id}
                      className="rounded-lg border border-border-subtle bg-secondary-bg p-2.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedTask(isOpen ? null : t.id)}
                        className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isOpen ? (
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" />
                          )}
                          <span className="font-medium text-foreground truncate">
                            {t.title}
                          </span>
                        </div>
                        <TaskStatusBadge status={t.status} />
                      </button>
                      {isOpen && (
                        <div className="mt-2 border-t border-border-subtle pt-2 text-[11px] text-secondary space-y-1">
                          <p>
                            <strong className="text-foreground">Agent:</strong>{" "}
                            {t.assignedAgent}
                          </p>
                          <p>{t.description}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
