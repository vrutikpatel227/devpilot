"use client";

import React, { useState } from "react";
import { Play, ShieldAlert, Terminal as TerminalIcon, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";

interface TerminalEntry {
  id: string;
  command: string;
  cwd: string;
  exitCode: number;
  duration: string;
  output: string[];
  approvalRequired?: boolean;
}

const INITIAL_HISTORY: TerminalEntry[] = [
  {
    id: "cmd-1",
    command: "pnpm test -- tests/catalog.unit.test.ts",
    cwd: "C:\\devpilot-workspace\\shopsphere-web",
    exitCode: 0,
    duration: "1.9s",
    output: [
      "✓ tests/catalog.unit.test.ts (42 tests) 1.9s",
      "Test Files  1 passed (1)",
      "Tests       42 passed (42)",
    ],
  },
  {
    id: "cmd-2",
    command: "pnpm test -- tests/checkout.integration.test.ts",
    cwd: "C:\\devpilot-workspace\\shopsphere-web",
    exitCode: 1,
    duration: "3.4s",
    output: [
      "✕ POST /api/webhooks/stripe returns 200 for valid signature",
      "  Expected: 200, Received: 400 (Webhook signature verification failed)",
      "Test Files  1 failed (1)",
    ],
  },
];

export default function TerminalPage() {
  const { activeProject, pushToast } = useDevPilot();
  const [history, setHistory] = useState<TerminalEntry[]>(INITIAL_HISTORY);
  const [command, setCommand] = useState("pnpm run build");

  function handleRun(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = command.trim();
    if (!trimmed) return;

    const entry: TerminalEntry = {
      id: `cmd-${Date.now()}`,
      command: trimmed,
      cwd: activeProject.workspacePath,
      exitCode: 0,
      duration: "0.0s (Simulated)",
      approvalRequired: true,
      output: [
        `[SafeGuard Phase 1] Command "${trimmed}" queued for approval in ${activeProject.workspacePath}.`,
        "[Notice] Real DevBridge terminal execution will be enabled in Phase 2.",
      ],
    };
    setHistory((prev) => [entry, ...prev]);
    pushToast({
      title: "Command queued (Mock)",
      description: "SafeGuard requires explicit approval before DevBridge executes.",
      variant: "warning",
    });
  }

  return (
    <AppShell>
      <SectionHeader
        title="Terminal"
        description={`Controlled DevBridge terminal output, exit codes, and command history for ${activeProject.name}.`}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setHistory([])}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Output
          </Button>
        }
      />

      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning/10 p-3.5 text-xs text-warning">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <strong>SafeGuard Terminal Policy:</strong> Commands require explicit
          user approval before execution via DevBridge MCP. Phase 1 simulates
          output only and never claims unverified commands executed.
        </span>
      </div>

      <Card className="mb-5">
        <form onSubmit={handleRun} className="flex flex-col gap-2 sm:flex-row">
          <div className="flex flex-1 items-center gap-2 rounded-lg border border-border-subtle bg-background px-3 py-2 font-mono text-xs">
            <TerminalIcon className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span className="hidden text-muted sm:inline">
              {activeProject.workspacePath}&gt;
            </span>
            <input
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="Enter command to request SafeGuard execution..."
              className="flex-1 bg-transparent text-foreground focus:outline-none"
            />
          </div>
          <Button type="submit" size="md">
            <Play className="h-3.5 w-3.5" />
            Request Run (Mock)
          </Button>
        </form>
      </Card>

      <div className="space-y-4">
        {history.length === 0 ? (
          <Card className="py-10 text-center text-xs text-secondary">
            Terminal output cleared.
          </Card>
        ) : (
          history.map((item) => (
            <Card key={item.id} className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-foreground">
                  $ {item.command}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-muted">
                    {item.duration}
                  </span>
                  <Badge variant={item.exitCode === 0 ? "success" : "error"}>
                    Exit {item.exitCode}
                  </Badge>
                </div>
              </div>
              <p className="font-mono text-[11px] text-muted">cwd: {item.cwd}</p>
              <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-background p-3 font-mono text-xs leading-5 text-secondary">
                {item.output.join("\n")}
              </pre>
            </Card>
          ))
        )}
      </div>
    </AppShell>
  );
}
