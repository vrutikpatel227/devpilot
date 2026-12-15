"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Activity, Bot, Cpu, Radio, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { formatRelativeTime } from "@/lib/utils";

export default function LiveAgentMonitorPage() {
  const { liveAgents, liveEvents, sseConnected, activeProject, approvals } =
    useDevPilot();

  const orchestrator = liveAgents.find(
    (a) => a.agentId === "agent-orchestrator"
  );
  const subAgents = liveAgents.filter(
    (a) => a.agentId !== "agent-orchestrator"
  );
  const pendingApprovals = approvals.filter((a) => a.status === "Pending");

  return (
    <AppShell>
      <SectionHeader
        title="Live Agent Activity Monitor"
        description={`Real-time view of which DevPilot specialist is currently working on ${activeProject.name} (updates automatically without refresh).`}
        actions={
          <Badge variant={sseConnected ? "success" : "warning"} dot>
            <Radio className="h-3 w-3" />
            {sseConnected ? "Live Stream Connected" : "Connecting..."}
          </Badge>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Orchestrator -> Active Sub-Agents Tree */}
        <div className="space-y-4 lg:col-span-7">
          <Card className="border-accent/40 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-accent">
                  <Cpu className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold">
                    DevPilot Orchestrator (Main Agent)
                  </h2>
                  <p className="text-xs text-secondary">
                    Coordinates specialist agents &amp; enforces SafeGuard
                  </p>
                </div>
              </div>
              <Badge
                variant={
                  orchestrator?.status === "Working"
                    ? "accent"
                    : orchestrator?.status === "Completed"
                    ? "success"
                    : "default"
                }
                dot
              >
                {orchestrator?.status ?? "Idle"}
              </Badge>
            </div>
            <div className="rounded-lg border border-border-subtle bg-secondary-bg p-3 text-xs">
              <p className="font-medium text-foreground">
                {orchestrator?.currentTask ??
                  "Standing by for ChatGPT / MCP or Web Workspace prompt..."}
              </p>
              {orchestrator?.outputSummary && (
                <p className="mt-1 text-secondary">{orchestrator.outputSummary}</p>
              )}
            </div>
          </Card>

          <div className="pl-4 border-l-2 border-accent/30 space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Delegated Specialist Agents ({subAgents.length})
            </p>

            {subAgents.length === 0 ? (
              <Card className="py-8 text-center text-xs text-secondary">
                No specialist agents have been triggered yet in this session.
                Send a prompt from ChatGPT or AI Workspace to watch agents activate live.
              </Card>
            ) : (
              subAgents.map((agent) => (
                <motion.div
                  key={agent.agentId}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <Card className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Bot className="h-4 w-4 text-ai" />
                        <span className="text-sm font-semibold text-foreground">
                          {agent.agentName}
                        </span>
                        <span className="text-xs text-muted">• {agent.role}</span>
                      </div>
                      <Badge
                        variant={
                          agent.status === "Working"
                            ? "accent"
                            : agent.status === "Waiting Approval"
                            ? "warning"
                            : agent.status === "Completed"
                            ? "success"
                            : agent.status === "Failed"
                            ? "error"
                            : "default"
                        }
                        dot
                      >
                        {agent.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-foreground">{agent.currentTask}</p>
                    {agent.outputSummary && (
                      <p className="rounded-md bg-secondary-bg px-2.5 py-1.5 font-mono text-[11px] text-secondary">
                        {agent.outputSummary}
                      </p>
                    )}
                    <p className="text-[10px] text-muted">
                      Updated {formatRelativeTime(agent.updatedAt)}
                    </p>
                  </Card>
                </motion.div>
              ))
            )}
          </div>
        </div>

        {/* Right: Pending Approvals & Live Event Stream */}
        <div className="space-y-4 lg:col-span-5">
          {pendingApprovals.length > 0 && (
            <Card className="border-warning/40 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-warning">
                  <ShieldCheck className="h-4 w-4" />
                  {pendingApprovals.length} Approval(s) Waiting
                </span>
                <Link href="/approvals">
                  <Button size="sm" variant="secondary">
                    Review Now
                  </Button>
                </Link>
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
              <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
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
