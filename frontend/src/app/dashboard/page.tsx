"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  FolderKanban,
  ShieldCheck,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import {
  Badge,
  Button,
  Card,
  SectionHeader,
  SeverityBadge,
  TaskStatusBadge,
} from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { formatRelativeTime } from "@/lib/utils";

export default function DashboardPage() {
  const {
    mockUser,
    projects,
    activeProject,
    tasks,
    agents,
    approvals,
    errors,
  } = useDevPilot();

  const pendingApprovals = approvals.filter((a) => a.status === "Pending");
  const activeAgents = agents.filter(
    (a) => a.status === "Active" || a.status === "Waiting Approval"
  );
  const projectTasks = tasks.filter((t) => t.projectId === activeProject.id);
  const projectErrors = errors.filter((e) => e.projectId === activeProject.id);

  return (
    <AppShell>
      <SectionHeader
        title={`Welcome back, ${mockUser.name}`}
        description={`Active workspace: ${activeProject.name} (${activeProject.branch})`}
        actions={
          <>
            <Link href="/workspace">
              <Button size="sm">
                Open Agent Workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
            <Link href="/projects">
              <Button variant="secondary" size="sm">
                Manage Projects
              </Button>
            </Link>
          </>
        }
      />

      {/* KPI Overview */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-secondary">Active Projects</span>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/10 text-accent">
              <FolderKanban className="h-3.5 w-3.5" />
            </div>
          </div>
          <p className="text-2xl font-semibold tabular-nums tracking-tight">
            {projects.length}
          </p>
          <p className="text-[11px] text-muted">
            Stack: {activeProject.framework}
          </p>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-secondary">Active Agents</span>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-success/10 text-success">
              <Bot className="h-3.5 w-3.5" />
            </div>
          </div>
          <p className="text-2xl font-semibold tabular-nums tracking-tight">
            {activeAgents.length}
          </p>
          <p className="text-[11px] text-muted">
            {agents.length} specialists registered
          </p>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-secondary">
              SafeGuard Queue
            </span>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-warning/10 text-warning">
              <ShieldCheck className="h-3.5 w-3.5" />
            </div>
          </div>
          <p className="text-2xl font-semibold tabular-nums tracking-tight text-warning">
            {pendingApprovals.length}
          </p>
          <Link href="/approvals" className="inline-block text-[11px] font-medium text-accent hover:underline">
            Review approval queue →
          </Link>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-secondary">
              Project Health
            </span>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-success/10 text-success">
              <CheckCircle2 className="h-3.5 w-3.5" />
            </div>
          </div>
          <p className="text-2xl font-semibold tabular-nums tracking-tight">
            {activeProject.healthScore}%
          </p>
          <p className="text-[11px] text-muted">
            {projectErrors.length} open diagnostic(s)
          </p>
        </Card>
      </div>

      {/* Main Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent Tasks */}
        <Card className="space-y-4 p-0 lg:col-span-2">
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
            <h2 className="text-sm font-semibold">
              Recent Tasks — {activeProject.name}
            </h2>
            <Link href="/tasks" className="text-xs font-medium text-accent hover:underline">
              View all →
            </Link>
          </div>
          <div className="divide-y divide-border-subtle">
            {projectTasks.slice(0, 5).map((task) => (
              <div
                key={task.id}
                className="flex flex-col justify-between gap-2 px-4 py-3 transition-colors hover:bg-elevated/50 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-muted">{task.id}</span>
                    <p className="truncate text-sm font-medium text-foreground">
                      {task.title}
                    </p>
                  </div>
                  <p className="mt-0.5 text-xs text-secondary">
                    {task.assignedAgent} • {formatRelativeTime(task.startTime)}
                  </p>
                </div>
                <TaskStatusBadge status={task.status} />
              </div>
            ))}
          </div>
        </Card>

        {/* Pending Approvals & Errors */}
        <div className="space-y-6">
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Pending Approvals</h2>
              <Badge variant={pendingApprovals.length > 0 ? "warning" : "success"} dot>
                {pendingApprovals.length}
              </Badge>
            </div>
            {pendingApprovals.length === 0 ? (
              <p className="text-xs text-secondary">No operations waiting for approval.</p>
            ) : (
              <div className="space-y-2.5">
                {pendingApprovals.map((apr) => (
                  <div
                    key={apr.id}
                    className="rounded-lg border border-warning/25 bg-warning/5 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <Badge variant="warning">{apr.actionType}</Badge>
                      <span className="font-mono text-[11px] text-muted">{apr.id}</span>
                    </div>
                    <p className="mt-1.5 font-medium text-foreground">{apr.title}</p>
                    <Link
                      href="/approvals"
                      className="mt-2 inline-block font-medium text-accent hover:underline"
                    >
                      Inspect &amp; Decide →
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                <AlertTriangle className="h-4 w-4 text-error" />
                Recent Diagnostics
              </h2>
              <Link href="/testing" className="text-xs font-medium text-accent hover:underline">
                Debug →
              </Link>
            </div>
            <div className="space-y-2.5">
              {projectErrors.map((err) => (
                <div
                  key={err.id}
                  className="rounded-lg border border-border-subtle bg-elevated/70 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <SeverityBadge severity={err.severity} />
                    <span className="truncate font-mono text-[11px] text-muted">
                      {err.filePath}:{err.line}
                    </span>
                  </div>
                  <p className="mt-1.5 font-medium text-foreground">{err.title}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
