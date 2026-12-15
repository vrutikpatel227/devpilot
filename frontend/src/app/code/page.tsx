"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, FileCode2, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { apiFetch } from "@/lib/api";

export default function CodeWorkspacePage() {
  const { activeProject } = useDevPilot();
  const [dirPath, setDirPath] = useState(".");
  const [listingRaw, setListingRaw] = useState<string>("");
  const [selectedFilePath, setSelectedFilePath] = useState<string>("");
  const [fileContent, setFileContent] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFiles = useCallback(async () => {
    if (!activeProject.id || activeProject.id === "proj-empty") return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; result?: { content?: { text?: string }[] } }>(
        `/api/workspace/files?projectId=${encodeURIComponent(activeProject.id)}&path=${encodeURIComponent(dirPath)}`
      );
      const text =
        res.result?.content?.map((c) => c.text).filter(Boolean).join("\n") ??
        JSON.stringify(res.result, null, 2);
      setListingRaw(text);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "DevBridge MCP is not connected."
      );
      setListingRaw("");
    } finally {
      setLoading(false);
    }
  }, [activeProject.id, dirPath]);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  async function handleReadFile(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFilePath.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; result?: { content?: { text?: string }[] } }>(
        `/api/workspace/file?projectId=${encodeURIComponent(activeProject.id)}&path=${encodeURIComponent(selectedFilePath.trim())}`
      );
      const text =
        res.result?.content?.map((c) => c.text).filter(Boolean).join("\n") ??
        JSON.stringify(res.result, null, 2);
      setFileContent(text);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to read file.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell>
      <SectionHeader
        title="Live Code Workspace"
        description={`Real workspace explorer via DevBridge MCP for ${activeProject.name} (${activeProject.workspacePath}).`}
        actions={
          <Button size="sm" variant="secondary" loading={loading} onClick={loadFiles}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Files
          </Button>
        }
      />

      {error && (
        <Card className="mb-4 flex items-center gap-2.5 border-warning/40 bg-warning/10 text-xs text-warning">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Workspace Directory
            </span>
            <Badge variant="outline" className="font-mono text-[10px]">
              {dirPath}
            </Badge>
          </div>
          <div className="flex gap-2">
            <input
              value={dirPath}
              onChange={(e) => setDirPath(e.target.value)}
              placeholder="."
              className="flex-1 rounded-lg border border-border-subtle bg-elevated px-2.5 py-1.5 font-mono text-xs"
            />
            <Button size="sm" onClick={loadFiles}>
              List
            </Button>
          </div>
          <pre className="max-h-[460px] overflow-auto rounded-lg border border-border-subtle bg-background p-3 font-mono text-xs leading-5 text-secondary">
            {listingRaw || (loading ? "Loading from DevBridge..." : "No directory output.")}
          </pre>
        </Card>

        <Card className="space-y-3 lg:col-span-7">
          <form onSubmit={handleReadFile} className="flex gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-lg border border-border-subtle bg-elevated px-3 py-1.5">
              <FileCode2 className="h-4 w-4 text-accent" />
              <input
                value={selectedFilePath}
                onChange={(e) => setSelectedFilePath(e.target.value)}
                placeholder="Enter relative file path (e.g. package.json or devpilot-hello.txt)"
                className="flex-1 bg-transparent font-mono text-xs focus:outline-none"
              />
            </div>
            <Button type="submit" size="sm" loading={loading}>
              Read File
            </Button>
          </form>

          <pre className="min-h-[460px] max-h-[520px] overflow-auto rounded-lg border border-border-subtle bg-background p-4 font-mono text-xs leading-6 text-foreground">
            {fileContent || "Enter a file path above to inspect its live contents from DevBridge MCP."}
          </pre>
        </Card>
      </div>
    </AppShell>
  );
}
