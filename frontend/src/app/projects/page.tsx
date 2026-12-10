"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  FolderGit2,
  FolderPlus,
  HardDrive,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import {
  Badge,
  Button,
  Card,
  ListStateWrapper,
  SectionHeader,
} from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { Project } from "@/types/devpilot";
import { formatRelativeTime } from "@/lib/utils";

export default function ProjectsPage() {
  const { projects, activeProject, setActiveProjectId, createProject, deleteProject, pushToast } =
    useDevPilot();
  const [modalOpen, setModalOpen] = useState(false);
  const [listState, setListState] = useState<
    "populated" | "loading" | "empty" | "error"
  >("populated");

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [framework, setFramework] = useState("Next.js + TypeScript");
  const [workspacePath, setWorkspacePath] = useState("C:\\devpilot-workspace\\");
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [databaseProvider, setDatabaseProvider] =
    useState<Project["databaseProvider"]>("Supabase PostgreSQL");

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    createProject({
      name: name.trim(),
      description: description.trim(),
      framework,
      workspacePath,
      repositoryUrl,
      databaseProvider,
    });
    setModalOpen(false);
    setName("");
    setDescription("");
    setRepositoryUrl("");
  }

  return (
    <AppShell>
      <SectionHeader
        title="Projects"
        description="Manage local DevBridge workspaces, GitHub repositories, and project-scoped memory."
        actions={
          <>
            <select
              aria-label="Simulate list state"
              value={listState}
              onChange={(e) =>
                setListState(e.target.value as typeof listState)
              }
              className="rounded-lg border border-border-subtle bg-elevated px-2.5 py-1.5 text-xs text-secondary"
            >
              <option value="populated">State: Populated</option>
              <option value="loading">State: Loading</option>
              <option value="empty">State: Empty</option>
              <option value="error">State: Error</option>
            </select>
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              New / Open Project
            </Button>
          </>
        }
      />

      <ListStateWrapper
        state={listState}
        emptyTitle="No projects configured"
        emptyDescription="Create a new project from scratch or open an existing local workspace."
        onRetry={() => setListState("populated")}
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => {
            const isActive = project.id === activeProject.id;
            return (
              <Card
                key={project.id}
                className={`flex flex-col justify-between space-y-4 ${
                  isActive ? "border-accent/60 ring-1 ring-accent/30" : ""
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        {project.name}
                      </h2>
                      <p className="mt-0.5 text-xs text-secondary line-clamp-2">
                        {project.description}
                      </p>
                    </div>
                    <Badge
                      variant={
                        project.status === "Healthy"
                          ? "success"
                          : project.status === "Needs Attention"
                          ? "warning"
                          : "default"
                      }
                    >
                      {project.status}
                    </Badge>
                  </div>

                  <div className="space-y-1.5 rounded-lg border border-border-subtle bg-elevated p-2.5 text-xs">
                    <div className="flex items-center gap-2 text-secondary">
                      <HardDrive className="h-3.5 w-3.5 shrink-0 text-muted" />
                      <span className="truncate font-mono text-[11px]">
                        {project.workspacePath}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-secondary">
                      <FolderGit2 className="h-3.5 w-3.5 shrink-0 text-muted" />
                      <span className="truncate text-[11px]">
                        {project.repositoryUrl}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {project.techStack.map((t) => (
                      <Badge key={t} variant="outline" className="text-[11px]">
                        {t}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-border-subtle pt-3 text-xs">
                  <span className="text-muted">
                    Active {formatRelativeTime(project.lastActive || new Date().toISOString())}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        deleteProject(project.id).catch((err) =>
                          pushToast({
                            title: "Delete failed",
                            description: err instanceof Error ? err.message : "Error",
                            variant: "error",
                          })
                        )
                      }
                      title="Delete project from database"
                      className="rounded-md p-1.5 text-muted hover:bg-error/10 hover:text-error cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    {isActive ? (
                      <span className="inline-flex items-center gap-1 font-medium text-success">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Active
                      </span>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setActiveProjectId(project.id)}
                      >
                        Switch
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </ListStateWrapper>

      {/* Create / Open Project Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-lg space-y-4 p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FolderPlus className="h-4 w-4 text-accent" />
                <h2 className="text-base font-semibold">
                  Create or Open Project (Mock)
                </h2>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="text-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-secondary">
                  Project Name
                </label>
                <input
                  required
                  placeholder="e.g., InvoiceFlow SaaS"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-secondary">
                  Description
                </label>
                <textarea
                  rows={2}
                  placeholder="What are you building?"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-secondary">
                    Framework
                  </label>
                  <input
                    value={framework}
                    onChange={(e) => setFramework(e.target.value)}
                    className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-secondary">
                    Primary Database
                  </label>
                  <select
                    value={databaseProvider}
                    onChange={(e) =>
                      setDatabaseProvider(
                        e.target.value as Project["databaseProvider"]
                      )
                    }
                    className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                  >
                    <option value="Supabase PostgreSQL">Supabase PostgreSQL</option>
                    <option value="Neon PostgreSQL">Neon PostgreSQL</option>
                    <option value="SQLite">SQLite</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-secondary">
                  Authorized Local Workspace Path (DevBridge)
                </label>
                <input
                  value={workspacePath}
                  onChange={(e) => setWorkspacePath(e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-secondary">
                  GitHub Repository URL (Optional)
                </label>
                <input
                  placeholder="https://github.com/username/repo"
                  value={repositoryUrl}
                  onChange={(e) => setRepositoryUrl(e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit">Create Project</Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
