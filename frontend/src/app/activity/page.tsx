"use client";

import React, { useState } from "react";
import { Lock, Search } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import {
  Badge,
  Card,
  ListStateWrapper,
  SectionHeader,
} from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { formatRelativeTime } from "@/lib/utils";

export default function ActivityPage() {
  const { auditLogs } = useDevPilot();
  const [query, setQuery] = useState("");

  const filtered = auditLogs.filter(
    (log) =>
      log.agentName.toLowerCase().includes(query.toLowerCase()) ||
      log.toolName.toLowerCase().includes(query.toLowerCase()) ||
      log.actionSummary.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <AppShell>
      <SectionHeader
        title="Activity & Audit Log"
        description="RunLog & SafeGuard audit trail of user actions, agent tool calls, and approval decisions."
        actions={
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter audit log..."
              className="h-8 rounded-lg border border-border-subtle bg-elevated pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        }
      />

      <ListStateWrapper
        state={filtered.length === 0 ? "empty" : "populated"}
        emptyTitle="No audit entries found"
        emptyDescription="Try clearing your search filter."
      >
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-border-subtle bg-elevated text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">ID / Time</th>
                <th className="px-4 py-3 font-medium">Agent & Tool</th>
                <th className="px-4 py-3 font-medium">Action Summary</th>
                <th className="px-4 py-3 font-medium">Secrets</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filtered.map((entry) => (
                <tr key={entry.id} className="hover:bg-elevated/40">
                  <td className="px-4 py-3 align-top">
                    <p className="font-mono text-foreground">{entry.id}</p>
                    <p className="text-muted">
                      {formatRelativeTime(entry.timestamp)}
                    </p>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <p className="font-medium text-foreground">
                      {entry.agentName}
                    </p>
                    <p className="font-mono text-[11px] text-accent">
                      {entry.toolName}
                    </p>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <p className="text-foreground">{entry.actionSummary}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-secondary">
                      {entry.resultSummary}
                    </p>
                  </td>
                  <td className="px-4 py-3 align-top">
                    {entry.secretsMasked && (
                      <span className="inline-flex items-center gap-1 text-success">
                        <Lock className="h-3 w-3" />
                        Masked
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <Badge
                      variant={
                        entry.status === "Success"
                          ? "success"
                          : entry.status === "Pending"
                          ? "warning"
                          : "error"
                      }
                    >
                      {entry.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </ListStateWrapper>
    </AppShell>
  );
}
