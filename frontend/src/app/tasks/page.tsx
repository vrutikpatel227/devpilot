"use client";

import React, { useState } from "react";
import { RotateCcw, Trash2, XCircle } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import {
  Badge,
  Button,
  Card,
  ListStateWrapper,
  SectionHeader,
  TaskStatusBadge,
} from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { DevTask, TaskStatus } from "@/types/devpilot";
import { formatRelativeTime } from "@/lib/utils";

const STATUS_FILTERS: ("All" | TaskStatus)[] = [
  "All",
  "Pending",
  "Planning",
  "Waiting for Approval",
  "In Progress",
  "Completed",
  "Failed",
  "Blocked",
  "Cancelled",
];

export default function TasksPage() {
  const { tasks, activeProject, updateTaskStatus, deleteTask } = useDevPilot();
  const [filter, setFilter] = useState<"All" | TaskStatus>("All");
  const [selectedTask, setSelectedTask] = useState<DevTask | null>(null);

  const projectTasks = tasks.filter((t) => t.projectId === activeProject.id);
  const filtered = projectTasks.filter(
    (t) => filter === "All" || t.status === filter
  );

  const activeSelection =
    tasks.find((t) => t.id === selectedTask?.id) ?? filtered[0] ?? null;

  return (
    <AppShell>
      <SectionHeader
        title="Task Management"
        description={`Task execution graph, dependencies, and status tracking for ${activeProject.name}.`}
      />

      <div className="mb-5 flex flex-wrap gap-1.5">
        {STATUS_FILTERS.map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              filter === s
                ? "bg-accent text-white"
                : "border border-border-subtle bg-panel text-secondary hover:text-foreground"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ListStateWrapper
            state={filtered.length === 0 ? "empty" : "populated"}
            emptyTitle="No tasks match this filter"
            emptyDescription="Select another status filter or switch projects."
          >
            <div className="space-y-2.5">
              {filtered.map((task) => {
                const isSelected = activeSelection?.id === task.id;
                return (
                  <div
                    key={task.id}
                    onClick={() => setSelectedTask(task)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") setSelectedTask(task);
                    }}
                    className={`rounded-xl border p-4 transition-colors cursor-pointer ${
                      isSelected
                        ? "border-accent bg-panel"
                        : "border-border-subtle bg-panel hover:bg-elevated/60"
                    }`}
                  >
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-muted">
                            {task.id}
                          </span>
                          <h2 className="truncate text-sm font-semibold">
                            {task.title}
                          </h2>
                        </div>
                        <p className="mt-1 text-xs text-secondary">
                          {task.assignedAgent} • Started{" "}
                          {formatRelativeTime(task.startTime)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{task.priority}</Badge>
                        <TaskStatusBadge status={task.status} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </ListStateWrapper>
        </div>

        {/* Task Details Panel */}
        <Card className="h-fit space-y-4">
          {activeSelection ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs text-muted">
                    {activeSelection.id}
                  </span>
                  <h2 className="text-sm font-semibold">
                    {activeSelection.title}
                  </h2>
                </div>
                <TaskStatusBadge status={activeSelection.status} />
              </div>

              <p className="text-xs leading-relaxed text-secondary">
                {activeSelection.description}
              </p>

              <div className="space-y-2 rounded-lg border border-border-subtle bg-elevated p-3 text-xs">
                <div>
                  <span className="text-muted">User Request: </span>
                  <span className="text-foreground">
                    {activeSelection.userRequest}
                  </span>
                </div>
                <div>
                  <span className="text-muted">Assigned Agent: </span>
                  <span className="text-foreground">
                    {activeSelection.assignedAgent}
                  </span>
                </div>
                <div>
                  <span className="text-muted">Dependencies: </span>
                  <span className="font-mono text-foreground">
                    {activeSelection.dependencies.length > 0
                      ? activeSelection.dependencies.join(", ")
                      : "None"}
                  </span>
                </div>
                <div>
                  <span className="text-muted">Approval Required: </span>
                  <span className="text-foreground">
                    {activeSelection.approvalRequired ? "Yes (SafeGuard)" : "No"}
                  </span>
                </div>
              </div>

              {activeSelection.output && (
                <div className="rounded-lg border border-success/30 bg-success/10 p-3 text-xs text-foreground">
                  <p className="font-semibold text-success">Output</p>
                  <p className="mt-1">{activeSelection.output}</p>
                </div>
              )}

              {activeSelection.errorDetails && (
                <div className="rounded-lg border border-error/30 bg-error/10 p-3 text-xs text-foreground">
                  <p className="font-semibold text-error">Error Details</p>
                  <p className="mt-1">{activeSelection.errorDetails}</p>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {activeSelection.status !== "Completed" &&
                  activeSelection.status !== "Cancelled" && (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() =>
                        updateTaskStatus(activeSelection.id, "Cancelled")
                      }
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel Task
                    </Button>
                  )}
                {(activeSelection.status === "Failed" ||
                  activeSelection.status === "Cancelled") && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      updateTaskStatus(activeSelection.id, "In Progress")
                    }
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry
                  </Button>
                )}
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => deleteTask(activeSelection.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </div>
            </>
          ) : (
            <p className="text-xs text-secondary">
              Select a task to inspect details, dependencies, and outputs.
            </p>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
