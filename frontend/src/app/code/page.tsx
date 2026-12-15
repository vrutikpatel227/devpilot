"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, FileCode2, Folder, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { apiFetch } from "@/lib/api";

export default function CodeWorkspacePage() {
  const { activeProject } = useDevPilot();
  const [dirPath, setDirPath] = useState(".");
  const [entries, setEntries] = useState<string[]>([]);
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
      const res = await apiFetch<{
        ok: boolean;
        path?: string;
        result?: { content?: { text?: string }[] };
      }>(
        `/api/workspace/files?projectId=${encodeURIComponent(activeProject.id)}&path=${encodeURIComponent(dirPath)}`
      );
      const text =
        res.result?.content?.map((c) => c.text).filter(Boolean).join("\n") ??
        JSON.stringify(res.result, null, 2);
      setListingRaw(text);

      // Parse file/folder lines cleanly if JSON array or newline list
      let parsedList: string[] = [];
      try {
        const j = JSON.parse(text);
        if (Array.isArray(j)) {
          parsedList = j.map((item) =>
            typeof item === "string"
              ? item
              : (item as { name?: string; path?: string }).name ||
                (item as { path?: string }).path ||
                JSON.stringify(item)
          );
        } else if (Array.isArray((j as { entries?: unknown[] }).entries)) {
          parsedList = (j as { entries: unknown[] }).entries.map((e) =>
            typeof e === "string"
              ? e
              : (e as { name?: string }).name || JSON.stringify(e)
          );
        }
      } catch {
        parsedList = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
      }
      setEntries(parsedList);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "DevBridge MCP is not connected."
      );
      setListingRaw("");
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [activeProject.id, dirPath]);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  async function openFile(targetPath: string) {
    if (!targetPath.trim()) return;
    setSelectedFilePath(targetPath);
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; result?: { content?: { text?: string }[] } }>(
        `/api/workspace/file?projectId=${encodeURIComponent(activeProject.id)}&path=${encodeURIComponent(targetPath.trim())}`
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
        <Card className="space-y-3 lg:col-span-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Workspace Files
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

          {entries.length > 0 ? (
            <div className="max-h-[460px] space-y-1 overflow-y-auto">
              {entries.map((entry, idx) => {
                const clean = entry.replace(/^\[(?:DIR|FILE)\]\s*/i, "").trim();
                const isDir = /^\[DIR\]/i.test(entry) || clean.endsWith("/");
                return (
                  <button
                    key={`${entry}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (isDir) {
                        setDirPath(clean.replace(/\/$/, ""));
                      } else {
                        openFile(dirPath === "." ? clean : `${dirPath}/${clean}`);
                      }
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-mono text-xs text-secondary hover:bg-elevated hover:text-foreground cursor-pointer"
                  >
                    {isDir ? (
                      <Folder className="h-3.5 w-3.5 shrink-0 text-accent" />
                    ) : (
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-muted" />
                    )}
                    <span className="truncate">{clean}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <pre className="max-h-[460px] overflow-auto rounded-lg border border-border-subtle bg-background p-3 font-mono text-xs leading-5 text-secondary">
              {listingRaw || (loading ? "Loading from DevBridge..." : "No files found in workspace.")}
            </pre>
          )}
        </Card>

        <Card className="space-y-3 lg:col-span-8">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              openFile(selectedFilePath);
            }}
            className="flex gap-2"
          >
            <div className="flex flex-1 items-center gap-2 rounded-lg border border-border-subtle bg-elevated px-3 py-1.5">
              <FileCode2 className="h-4 w-4 text-accent" />
              <input
                value={selectedFilePath}
                onChange={(e) => setSelectedFilePath(e.target.value)}
                placeholder="Click a file on the left or enter path (e.g. package.json)"
                className="flex-1 bg-transparent font-mono text-xs focus:outline-none"
              />
            </div>
            <Button type="submit" size="sm" loading={loading}>
              Read File
            </Button>
          </form>

          <pre className="min-h-[460px] max-h-[540px] overflow-auto rounded-lg border border-border-subtle bg-background p-4 font-mono text-xs leading-6 text-foreground">
            {fileContent || "Select a file from the left panel to inspect its live contents from DevBridge MCP."}
          </pre>
        </Card>
      </div>
    </AppShell>
  );
}
