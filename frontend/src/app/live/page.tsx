"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Activity, Bot, Check, Clock, Cpu, Radio, ShieldCheck, X } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { formatRelativeTime } from "@/lib/utils";

function formatClock(iso?: string): string {
  if (!iso) return "--:--:--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--:--";
  return d.toLocaleTimeString([], { hour12: false });
}

function formatDuration(startIso?: string, endIso?: string, nowMs?: number): string {
  if (!startIso) return "0s";
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : nowMs ?? Date.now();
  if (Number.isNaN(start) || Number.isNaN(end)) return "0s";
  const secs = Math.max(0, Math.round((end - start) / 1000));
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  return `${mins}m ${secs % 60}s`;
}

function getAgentCardStyle(status: string) {
  if (status === "Working") {
    return {
      card: "border-emerald-500/60 bg-emerald-500/8",
      num: "bg-emerald-500 text-slate-950",
      label: "NOW ACTIVE",
      badgeClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/40",
      dotClass: "bg-emerald-400 animate-pulse",
    };
  }
  if (status === "Waiting Approval") {
    return {
      card: "border-amber-500/60 bg-amber-500/8",
      num: "bg-amber-500 text-slate-950",
      label: "WAITING APPROVAL",
      badgeClass: "bg-amber-500/15 text-amber-400 border-amber-500/40",
      dotClass: "bg-amber-400 animate-pulse",
    };
  }
  if (status === "Failed") {
    return {
      card: "border-rose-500/60 bg-rose-500/8",
      num: "bg-rose-500 text-white",
      label: "ERROR / FAILED",
      badgeClass: "bg-rose-500/15 text-rose-400 border-rose-500/40",
      dotClass: "bg-rose-400",
    };
  }
  if (status === "Completed") {
    return {
      card: "border-accent/35 bg-panel",
      num: "bg-accent/20 text-accent",
      label: "COMPLETED",
      badgeClass: "bg-accent/12 text-accent border-accent/30",
      dotClass: "bg-accent",
    };
  }
  return {
    card: "border-border-subtle bg-panel",
    num: "bg-elevated text-secondary",
    label: "IDLE",
    badgeClass: "bg-elevated text-secondary border-border-subtle",
    dotClass: "bg-secondary",
  };
}

export default function LiveAgentMonitorPage() {
  const {
    liveAgents,
    liveEvents,
    sseConnected,
    activeProject,
    approvals,
    decideApproval,
    tasks,
  } = useDevPilot();
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    setNowMs(Date.now());
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const sortedLive = [...liveAgents].sort(
    (a, b) => (a.seq ?? 999) - (b.seq ?? 999)
  );
  const orchestrator = sortedLive.find(
    (a) => a.agentId === "agent-orchestrator" || a.agentId === "orchestrator"
  );
  const liveSubs = sortedLive.filter(
    (a) => a.agentId !== "agent-orchestrator" && a.agentId !== "orchestrator"
  );

  // Merge active project tasks that haven't appeared in liveSubs yet so the full hierarchy under Orchestrator is always visible
  const seenNames = new Set(liveSubs.map((a) => a.agentName.toLowerCase()));
  const taskDerived = tasks
    .filter(
      (t) =>
        t.projectId === activeProject.id &&
        !seenNames.has(t.assignedAgent.toLowerCase())
    )
    .slice(0, 8)
    .map((t, idx) => ({
      seq: 500 + idx,
      agentId: `task-${t.id}`,
      agentName: t.assignedAgent,
      role: t.title,
      status: (t.status === "In Progress"
        ? "Working"
        : t.status === "Waiting for Approval"
        ? "Waiting Approval"
        : t.status === "Completed"
        ? "Completed"
        : t.status === "Failed"
        ? "Failed"
        : "Idle") as "Idle" | "Working" | "Waiting Approval" | "Completed" | "Failed",
      currentTask: t.title,
      projectId: t.projectId,
      startedAt: t.startTime,
      updatedAt: t.completionTime || t.startTime,
      outputSummary: t.output,
    }));

  const subAgents = [...liveSubs, ...taskDerived];
  const nowWorking = [orchestrator, ...subAgents].filter(
    (a): a is NonNullable<typeof a> =>
      Boolean(a && (a.status === "Working" || a.status === "Waiting Approval"))
  );
  const pendingApprovals = approvals.filter((a) => a.status === "Pending");

  return (
    <AppShell>
      <SectionHeader
        title="Live Agent Activity Monitor"
        description={`Numbered execution sequence for ${activeProject.name} — see who is active right now and who ran 1st, 2nd, 3rd.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono">
              <Clock className="h-3 w-3" />
              {nowMs ? new Date(nowMs).toLocaleTimeString([], { hour12: false }) : "--:--:--"}
            </Badge>
            <Badge variant={sseConnected ? "success" : "warning"} dot>
              <Radio className="h-3 w-3" />
              {sseConnected ? "Live Stream Connected" : "Connecting..."}
            </Badge>
          </div>
        }
      />

      {/* Color Legend & Now Active Summary */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-panel px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            Green = Now Active
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-400 font-medium">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            Yellow = Waiting Approval
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-400 font-medium">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
            Red = Error / Failed
          </span>
          <span className="inline-flex items-center gap-1.5 text-accent font-medium">
            <span className="h-2.5 w-2.5 rounded-full bg-accent" />
            Teal = Completed
          </span>
        </div>
        <span className="font-mono text-[11px] text-secondary">
          {nowWorking.length > 0
            ? `Active now: ${nowWorking.map((a) => a.agentName).join(", ")}`
            : "All agents standing by"}
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Numbered Execution Sequence */}
        <div className="space-y-4 lg:col-span-7">
          {(() => {
            const st = getAgentCardStyle(orchestrator?.status ?? "Idle");
            return (
              <Card className={`space-y-3 ${st.card}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-accent">
                      <Cpu className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold">
                        0. DevPilot Orchestrator (Main Coordinator)
                      </h2>
                      <p className="text-xs text-secondary">
                        Routes requests &amp; coordinates specialist sequence
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.badgeClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${st.dotClass}`} />
                    {st.label}
                  </span>
                </div>
                <div className="rounded-lg border border-border-subtle bg-secondary-bg p-3 text-xs">
                  <p className="font-medium text-foreground">
                    {orchestrator?.currentTask ??
                      "Standing by for ChatGPT / MCP or AI Workspace prompt..."}
                  </p>
                  {orchestrator?.outputSummary && (
                    <p className="mt-1 text-secondary">
                      {orchestrator.outputSummary}
                    </p>
                  )}
                </div>
              </Card>
            );
          })()}

          <div className="space-y-3 pl-4 border-l-2 border-border-strong">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Specialist Execution Sequence ({subAgents.length})
            </p>

            {subAgents.length === 0 ? (
              <Card className="py-8 text-center text-xs text-secondary">
                No specialist agents have run yet in this session. Send a prompt
                from ChatGPT or AI Workspace to see the numbered live sequence (1, 2, 3...).
              </Card>
            ) : (
              subAgents.map((agent, idx) => {
                const st = getAgentCardStyle(agent.status);
                return (
                  <motion.div
                    key={agent.agentId}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <Card className={`space-y-2 ${st.card}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold ${st.num}`}
                          >
                            {idx + 1}
                          </span>
                          <Bot className="h-4 w-4 text-muted" />
                          <div>
                            <span className="text-sm font-semibold text-foreground">
                              {agent.agentName}
                            </span>
                            <span className="ml-2 text-xs text-muted">
                              {agent.role}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.badgeClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${st.dotClass}`} />
                          {st.label}
                        </span>
                      </div>
                      <p className="text-xs text-foreground">{agent.currentTask}</p>
                      {agent.outputSummary && (
                        <p className="rounded-md bg-secondary-bg px-2.5 py-1.5 font-mono text-[11px] text-secondary">
                          {agent.outputSummary}
                        </p>
                      )}
                      <p className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-muted">
                        <span>Start: {formatClock(agent.startedAt)}</span>
                        <span>•</span>
                        <span>Updated: {formatClock(agent.updatedAt)}</span>
                        <span>•</span>
                        <span className="text-foreground">
                          {agent.status === "Working" || agent.status === "Waiting Approval"
                            ? `Running ${formatDuration(agent.startedAt, undefined, nowMs)}`
                            : `Elapsed ${formatDuration(agent.startedAt, agent.updatedAt)}`}
                        </span>
                        <span>({formatRelativeTime(agent.updatedAt)})</span>
                      </p>
                    </Card>
                  </motion.div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Pending Approvals & Live Event Stream */}
        <div className="space-y-4 lg:col-span-5">
          {pendingApprovals.length > 0 && (
            <Card className="border-amber-500/50 bg-amber-500/8 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                  <ShieldCheck className="h-4 w-4" />
                  {pendingApprovals.length} Approval(s) Waiting
                </span>
                <Link href="/approvals">
                  <Button size="sm" variant="secondary">
                    Review All
                  </Button>
                </Link>
              </div>
              <div className="space-y-2">
                {pendingApprovals.slice(0, 3).map((apr) => (
                  <div
                    key={apr.id}
                    className="rounded-lg border border-amber-500/30 bg-panel p-2.5 text-xs space-y-2"
                  >
                    <p className="font-medium text-foreground truncate">{apr.title}</p>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        onClick={() => decideApproval(apr.id, "Approved")}
                      >
                        <Check className="h-3 w-3" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => decideApproval(apr.id, "Rejected")}
                      >
                        <X className="h-3 w-3" />
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Activity className="h-4 w-4 text-accent" />
              Real-Time Event Stream
            </h2>
            {liveEvents.length === 0 ? (
              <p className="text-xs text-secondary">
                Listening for live MCP, SafeGuard, and DevBridge events...
              </p>
            ) : (
              <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
                {liveEvents.map((ev, i) => (
                  <div
                    key={`${ev.timestamp}-${i}`}
                    className="rounded-lg border border-border-subtle bg-secondary-bg p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {ev.type}
                      </Badge>
                      <span className="text-[10px] text-muted">
                        {formatRelativeTime(ev.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-mono text-[11px] text-secondary">
                      {JSON.stringify(ev.payload)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
