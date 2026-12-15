"use client";

import React, { useState } from "react";
import Link from "next/link";
import { FlaskConical, Play } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { apiFetch } from "@/lib/api";
import { formatRelativeTime } from "@/lib/utils";

export default function TestingPage() {
  const { activeProject, testSuites, pushToast } = useDevPilot();
  const [command, setCommand] = useState("pnpm test");
  const [running, setRunning] = useState(false);
  const [pendingApprovalId, setPendingApprovalId] = useState<string | null>(null);

  async function handleRunTests(approvalId?: string) {
    setRunning(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        requiresApproval?: boolean;
        approvalId?: string;
        error?: string;
      }>("/api/testing/run", {
        method: "POST",
        body: JSON.stringify({
          projectId: activeProject.id,
          command,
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
      } else if (res.ok) {
        setPendingApprovalId(null);
        pushToast({ title: "Tests executed via DevBridge", variant: "success" });
      } else {
        pushToast({
          title: "Test run failed",
          description: res.error ?? "Check output.",
          variant: "error",
        });
      }
    } catch (err) {
      pushToast({
        title: "Test request failed",
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    } finally {
      setRunning(false);
    }
  }

  return (
    <AppShell>
      <SectionHeader
        title="Testing & QA"
        description={`Live test execution via Testing & QA Agent + DevBridge MCP for ${activeProject.name}.`}
      />

      <Card className="mb-6">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="pnpm test"
            className="flex-1 rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs"
          />
          <Button size="sm" loading={running} onClick={() => handleRunTests()}>
            <Play className="h-3.5 w-3.5" />
            Run Tests
          </Button>
          {pendingApprovalId && (
            <>
              <Link href="/approvals">
                <Button size="sm" variant="secondary">
                  Approve {pendingApprovalId}
                </Button>
              </Link>
              <Button
                size="sm"
                variant="success"
                loading={running}
                onClick={() => handleRunTests(pendingApprovalId)}
              >
                Re-run with Approval
              </Button>
            </>
          )}
        </div>
      </Card>

      {testSuites.length === 0 ? (
        <Card className="py-10 text-center text-xs text-secondary">
          No test runs recorded yet in this session. Run tests here or ask ChatGPT:
          &ldquo;Run tests for my project&rdquo;.
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {testSuites.map((suite) => (
            <Card key={suite.id} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <FlaskConical className="h-4 w-4 text-accent" />
                  {suite.name}
                </span>
                <Badge
                  variant={
                    suite.status === "Passed"
                      ? "success"
                      : suite.status === "Running"
                      ? "warning"
                      : "error"
                  }
                  dot
                >
                  {suite.status}
                </Badge>
              </div>
              <p className="text-xs text-muted">
                {suite.lastRun ? formatRelativeTime(suite.lastRun) : "just now"}
              </p>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
