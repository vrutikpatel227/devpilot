"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Bot,
  ChevronDown,
  ChevronRight,
  Loader2,
  Paperclip,
  Send,
  ShieldCheck,
  Sparkles,
  User,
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
  "Create a complete SaaS application with authentication, dashboard and database integration.",
  "Find and fix errors in my project",
  "Connect my application to Supabase",
  "Prepare my application for production",
];

const EXECUTION_TIMELINE = [
  {
    id: "tl-1",
    label: "User Request Received",
    agent: "DevPilot Core",
    status: "Completed" as const,
    time: "08:01 UTC",
    detail: "Parsed Stripe webhook 400 & double-submit intent for ShopSphere.",
  },
  {
    id: "tl-2",
    label: "Requirements & Root Cause Analyzed",
    agent: "Debugger Agent",
    status: "Completed" as const,
    time: "08:08 UTC",
    detail: "Located global express.json() running before raw webhook route.",
  },
  {
    id: "tl-3",
    label: "Backend Patch Prepared",
    agent: "Backend Agent",
    status: "Waiting for Approval" as const,
    time: "08:11 UTC",
    detail: "SafeGuard approval APR-301 required before writing stripe-webhook.ts.",
  },
  {
    id: "tl-4",
    label: "Frontend Loading Guard",
    agent: "Frontend Agent",
    status: "In Progress" as const,
    time: "08:12 UTC",
    detail: "Updating CheckoutButton.tsx with disabled loading state.",
  },
  {
    id: "tl-5",
    label: "Integration Testing & Code Review",
    agent: "Testing & QA Agent",
    status: "Blocked" as const,
    time: "Pending",
    detail: "Waiting for APR-301 approval before re-running Vitest suite.",
  },
];

export default function AgentWorkspacePage() {
  const {
    activeProject,
    chatMessages,
    sendChatMessage,
    isOrchestrating,
    agents,
    approvals,
  } = useDevPilot();
  const [input, setInput] = useState("");
  const [attachedContext, setAttachedContext] = useState("src/routes/stripe-webhook.ts");
  const [expandedStep, setExpandedStep] = useState<string | null>("tl-2");

  const projectMessages = chatMessages.filter(
    (m) => m.projectId === activeProject.id || m.projectId === "proj-shopsphere"
  );
  const activeAgents = agents.filter(
    (a) => a.status === "Active" || a.status === "Waiting Approval"
  );
  const pendingApprovals = approvals.filter((a) => a.status === "Pending");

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
            {activeProject.branch}
          </Badge>
          <Badge
            variant={activeProject.devBridgeConnected ? "success" : "warning"}
            dot
          >
            {activeProject.devBridgeConnected ? "DevBridge Connected (Mock)" : "Offline"}
          </Badge>
          <Badge variant="ai" dot>
            {isOrchestrating ? "Orchestrating..." : "Task: Waiting for Approval"}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/code">
            <Button variant="secondary" size="sm">
              Open Code
            </Button>
          </Link>
          <Link href="/approvals">
            <Button variant="secondary" size="sm">
              Approvals ({pendingApprovals.length})
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Main Conversation + Composer */}
        <Card className="flex min-h-[460px] h-[calc(100dvh-13rem)] flex-col p-0 sm:h-[680px] lg:col-span-8">
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-ai" />
              <span className="text-sm font-semibold">DevPilot Core Orchestrator</span>
            </div>
            <Badge variant="outline">
              <Sparkles className="h-3 w-3 text-ai" />
              Phase 1 Simulated Mode
            </Badge>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {projectMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {msg.role !== "user" && (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-ai/15 text-ai">
                    <Bot className="h-4 w-4" />
                  </div>
                )}
                <div
                  className={`max-w-[88%] space-y-3 rounded-xl border p-3.5 text-sm ${
                    msg.role === "user"
                      ? "border-accent/35 bg-accent/12 text-foreground"
                      : "border-border-subtle bg-secondary-bg text-foreground"
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 text-[11px] text-muted">
                    <span>
                      {msg.role === "user" ? "Developer" : "DevPilot Core"}
                    </span>
                    <span>{formatRelativeTime(msg.timestamp)}</span>
                  </div>

                  <p className="whitespace-pre-line text-xs leading-relaxed sm:text-sm">
                    {msg.content}
                  </p>

                  {msg.planSteps && (
                    <div className="space-y-2 border-t border-border-subtle pt-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                        Delegated Specialist Plan
                      </p>
                      {msg.planSteps.map((step) => (
                        <div
                          key={step.step}
                          className="flex flex-col justify-between gap-2 rounded-lg border border-border-subtle bg-panel p-2.5 text-xs sm:flex-row sm:items-center"
                        >
                          <div>
                            <span className="font-semibold text-foreground">
                              {step.step}. {step.agent}
                            </span>
                            <p className="text-secondary">{step.summary}</p>
                          </div>
                          <TaskStatusBadge status={step.status} />
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.approvalId && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-warning/30 bg-warning/10 p-2.5 text-xs">
                      <span className="flex items-center gap-1.5 text-warning">
                        <ShieldCheck className="h-4 w-4" />
                        SafeGuard Approval {msg.approvalId} required
                      </span>
                      <Link
                        href="/approvals"
                        className="font-semibold text-accent hover:underline"
                      >
                        Review →
                      </Link>
                    </div>
                  )}
                </div>
                {msg.role === "user" && (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-elevated text-secondary">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))}

            {isOrchestrating && (
              <div className="flex items-center gap-2 text-xs text-ai">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                DevPilot Core is analyzing requirements &amp; planning specialist tasks...
              </div>
            )}
          </div>

          {/* Premium Multiline Developer Composer */}
          <div className="border-t border-border-subtle bg-secondary-bg p-3 space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setInput(q)}
                  className="rounded-md border border-border-subtle bg-elevated px-2.5 py-1 text-[11px] text-secondary hover:border-border-strong hover:text-foreground cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={handleSend}
              className="rounded-xl border border-border-subtle bg-panel p-2.5 focus-within:border-accent"
            >
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Describe what you want to build, fix or improve..."
                className="w-full resize-none bg-transparent text-sm text-foreground placeholder:text-muted focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2">
                <div className="flex items-center gap-2 text-xs text-secondary">
                  <Paperclip className="h-3.5 w-3.5 text-muted" />
                  <select
                    aria-label="Context file"
                    value={attachedContext}
                    onChange={(e) => setAttachedContext(e.target.value)}
                    className="rounded border border-border-subtle bg-elevated px-2 py-1 font-mono text-[11px] text-foreground"
                  >
                    <option value="src/routes/stripe-webhook.ts">
                      src/routes/stripe-webhook.ts
                    </option>
                    <option value="src/components/CheckoutButton.tsx">
                      src/components/CheckoutButton.tsx
                    </option>
                    <option value="Entire Workspace">Entire Workspace</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <span className="hidden text-[11px] text-muted sm:inline">
                    Ctrl + Enter to send
                  </span>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!input.trim() || isOrchestrating}
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </Card>

        {/* Right Panel: Task Execution Timeline + Active Agents */}
        <div className="space-y-5 lg:col-span-4">
          <Card className="space-y-3">
            <h2 className="text-sm font-semibold">Task Execution Timeline</h2>
            <div className="space-y-2">
              {EXECUTION_TIMELINE.map((step) => {
                const open = expandedStep === step.id;
                return (
                  <div
                    key={step.id}
                    className="rounded-lg border border-border-subtle bg-secondary-bg text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedStep(open ? null : step.id)}
                      className="flex w-full items-center justify-between gap-2 p-2.5 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {open ? (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" />
                        )}
                        <span className="truncate font-medium text-foreground">
                          {step.label}
                        </span>
                      </div>
                      <TaskStatusBadge status={step.status} />
                    </button>
                    {open && (
                      <div className="border-t border-border-subtle px-3 py-2 text-secondary space-y-1">
                        <div className="flex justify-between text-[11px] text-muted">
                          <span>{step.agent}</span>
                          <span>{step.time}</span>
                        </div>
                        <p>{step.detail}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Active Specialist Team</h2>
              <Link href="/agents" className="text-xs text-accent hover:underline">
                All 23 →
              </Link>
            </div>
            <div className="space-y-2">
              {activeAgents.map((agent) => (
                <div
                  key={agent.id}
                  className="rounded-lg border border-border-subtle bg-secondary-bg p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{agent.name}</span>
                    <Badge
                      variant={
                        agent.status === "Waiting Approval" ? "warning" : "ai"
                      }
                      dot
                    >
                      {agent.status}
                    </Badge>
                  </div>
                  {agent.currentTask && (
                    <p className="mt-1 text-secondary">{agent.currentTask}</p>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
