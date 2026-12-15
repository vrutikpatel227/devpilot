"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Play, ShieldAlert, Terminal as TerminalIcon } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { apiFetch } from "@/lib/api";

export default function TerminalPage() {
  const { activeProject, liveTerminalEntries, pushToast } = useDevPilot();
  const [command, setCommand] = useState("node -v");
  const [running, setRunning] = useState(false);
  const [pendingApprovalId, setPendingApprovalId] = useState<string | null>(null);

  async function handleRun(e: React.FormEvent, approvalId?: string) {
    e.preventDefault();
    const trimmed = command.trim();
    if (!trimmed) return;
    setRunning(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        requiresApproval?: boolean;
        approvalId?: string;
        error?: string;
      }>("/api/terminal/run", {
        method: "POST",
        body: JSON.stringify({
          projectId: activeProject.id,
          command: trimmed,
          approvalId,
        }),
      });
      if (res.requiresApproval && res.approvalId) {
        setPendingApprovalId(res.approvalId);
        pushToast({
          title: `SafeGuard Approval Required (${res.approvalId})`,
          description: "Approve in /approvals, then click Run with Approval.",
          variant: "warning",
        });
      } else if (!res.ok) {
        pushToast({
          title: "Command failed",
          description: res.error ?? "DevBridge returned an error.",
          variant: "error",
        });
      } else {
        setPendingApprovalId(null);
        pushToast({ title: "Command executed via DevBridge", variant: "success" });
      }
    } catch (err) {
      pushToast({
        title: "Terminal request failed",
        description: err instanceof Error ? err.message : "Check backend.",
        variant: "error",
      });
    } finally {
      setRunning(false);
    }
  }

  return (
    <AppShell>
      <SectionHeader
        title="Live Terminal"
        description={`Real DevBridge command execution (SafeGuard-gated) for ${activeProject.name}.`}
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3.5 text-xs text-warning">
        <span className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          Commands require SafeGuard approval before DevBridge executes them.
        </span>
        {pendingApprovalId && (
          <Link href="/approvals" className="font-semibold underline">
            Approve {pendingApprovalId} →
          </Link>
        )}
      </div>

      <Card className="mb-5">
        <form onSubmit={(e) => handleRun(e)} className="flex flex-col gap-2 sm:flex-row">
          <div className="flex flex-1 items-center gap-2 rounded-lg border border-border-subtle bg-background px-3 py-2 font-mono text-xs">
            <TerminalIcon className="h-3.5 w-3.5 shrink-0 text-accent" />
            <input
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="Enter command (e.g., node -v, pnpm test)"
              className="flex-1 bg-transparent text-foreground focus:outline-none"
            />
          </div>
          <Button type="submit" size="md" loading={running}>
            <Play className="h-3.5 w-3.5" />
            Run Command
          </Button>
          {pendingApprovalId && (
            <Button
              type="button"
              variant="success"
              size="md"
              loading={running}
              onClick={(e) => handleRun(e, pendingApprovalId)}
            >
              Run with {pendingApprovalId}
            </Button>
          )}
        </form>
      </Card>

      <div className="space-y-4">
        {liveTerminalEntries.length === 0 ? (
          <Card className="py-10 text-center text-xs text-secondary">
            No terminal commands executed yet in this session.
          </Card>
        ) : (
          liveTerminalEntries.map((item) => (
            <Card key={item.id} className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-foreground">
                  $ {item.command}
                </span>
                <Badge variant={item.exitCode === 0 ? "success" : "error"}>
                  Exit {item.exitCode}
                </Badge>
              </div>
              <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-background p-3 font-mono text-xs leading-5 text-secondary">
                {typeof item.output === "string"
                  ? item.output
                  : JSON.stringify(item.output, null, 2)}
              </pre>
            </Card>
          ))
        )}
      </div>
    </AppShell>
  );
}
