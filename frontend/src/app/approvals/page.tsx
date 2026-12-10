"use client";

import React from "react";
import { motion } from "framer-motion";
import { Check, ShieldCheck, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import {
  Badge,
  Button,
  Card,
  ListStateWrapper,
  SectionHeader,
} from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { formatRelativeTime } from "@/lib/utils";

export default function ApprovalsPage() {
  const { approvals, decideApproval, deleteApproval } = useDevPilot();

  const pending = approvals.filter((a) => a.status === "Pending");
  const decided = approvals.filter((a) => a.status !== "Pending");

  return (
    <AppShell>
      <SectionHeader
        title="SafeGuard Approvals"
        description="Explicit user approval is required before file writes, terminal commands, migrations, pushes, or production deploys."
        actions={
          <Badge variant={pending.length > 0 ? "warning" : "success"}>
            <ShieldCheck className="h-3.5 w-3.5" />
            {pending.length} Pending Approval(s)
          </Badge>
        }
      />

      <div className="space-y-6">
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Pending Operations</h2>
          <ListStateWrapper
            state={pending.length === 0 ? "empty" : "populated"}
            emptyTitle="No pending SafeGuard approvals"
            emptyDescription="All sensitive operations have been reviewed."
          >
            <div className="space-y-4">
              {pending.map((item) => (
                <motion.div
                  key={item.id}
                  layout
                  transition={{ duration: 0.5 }}
                >
                  <Card className="space-y-4 border-warning/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="warning">{item.actionType}</Badge>
                        <span className="font-mono text-xs text-muted">
                          {item.id} • {item.taskId}
                        </span>
                        <span className="text-xs text-secondary">
                          {item.projectName}
                        </span>
                      </div>
                      <span className="text-xs text-muted">
                        Requested by {item.requestedByAgent} •{" "}
                        {formatRelativeTime(item.requestedAt)}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold">{item.title}</h3>

                    <div className="grid gap-3 text-xs md:grid-cols-2">
                      <div className="rounded-lg border border-border-subtle bg-elevated p-3 space-y-1">
                        <p className="font-semibold text-foreground">
                          What will happen
                        </p>
                        <p className="text-secondary">{item.whatWillHappen}</p>
                      </div>
                      <div className="rounded-lg border border-border-subtle bg-elevated p-3 space-y-1">
                        <p className="font-semibold text-foreground">
                          Why required & consequences
                        </p>
                        <p className="text-secondary">{item.whyRequired}</p>
                        <p className="text-warning">{item.potentialConsequences}</p>
                      </div>
                    </div>

                    <div className="space-y-1 text-xs">
                      <p className="font-medium text-secondary">
                        Affected files / resources:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {item.affectedResources.map((r) => (
                          <span
                            key={r}
                            className="rounded-md border border-border-subtle bg-background px-2 py-1 font-mono text-[11px]"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </div>

                    {item.commandOrDiffPreview && (
                      <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-background p-3 font-mono text-xs text-foreground">
                        {item.commandOrDiffPreview}
                      </pre>
                    )}

                    <div className="flex flex-wrap justify-end gap-2 border-t border-border-subtle pt-3">
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => decideApproval(item.id, "Rejected")}
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject Action
                      </Button>
                      <Button
                        variant="success"
                        size="sm"
                        onClick={() => decideApproval(item.id, "Approved")}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve (Simulated)
                      </Button>
                    </div>
                  </Card>
                </motion.div>
              ))}
            </div>
          </ListStateWrapper>
        </section>

        {/* Approval History */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Approval History</h2>
          <div className="space-y-2">
            {decided.map((item) => (
              <Card
                key={item.id}
                className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted">{item.id}</span>
                    <span className="text-sm font-medium">{item.title}</span>
                  </div>
                  <p className="text-xs text-secondary">
                    {item.actionType} • {item.projectName}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    variant={item.status === "Approved" ? "success" : "error"}
                  >
                    {item.status}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => deleteApproval(item.id)}
                    title="Delete approval record from database"
                    className="rounded-md p-1.5 text-muted hover:bg-error/10 hover:text-error cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
