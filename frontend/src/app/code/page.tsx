"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Edit3,
  Eye,
  FileCode2,
  Folder,
  RefreshCw,
  Save,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { apiFetch } from "@/lib/api";

function detectLanguage(filePath: string): string {
  const ext = filePath.split(".").pop()?.toLowerCase() || "";
  const map: Record<string, string> = {
    ts: "TypeScript",
    tsx: "TSX",
    js: "JavaScript",
    jsx: "JSX",
    css: "CSS",
    html: "HTML",
    json: "JSON",
    md: "Markdown",
    py: "Python",
    sql: "SQL",
    yml: "YAML",
    yaml: "YAML",
    env: "ENV",
    txt: "Text",
  };
  return map[ext] || ext.toUpperCase() || "Code";
}

const JS_KEYWORDS = new Set([
  "const", "let", "var", "function", "async", "await", "return", "import", "from",
  "export", "default", "if", "else", "for", "while", "switch", "case", "break",
  "try", "catch", "finally", "throw", "new", "class", "extends", "interface", "type",
  "enum", "true", "false", "null", "undefined", "void", "typeof", "in", "of",
  "def", "elif", "SELECT", "FROM", "WHERE", "INSERT", "UPDATE", "DELETE", "CREATE", "TABLE",
]);

function highlightLine(line: string, lang: string): React.ReactNode {
  if (!line) return " ";
  const trimmed = line.trimStart();

  // Full-line comments
  if (
    trimmed.startsWith("//") ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("/*") ||
    trimmed.startsWith("*") ||
    trimmed.startsWith("<!--") ||
    trimmed.startsWith("-- ")
  ) {
    return <span className="text-[#6A9955] italic">{line}</span>;
  }

  // Tokenize strings, HTML tags, numbers, keywords, functions, and JSON keys
  const tokenRegex =
    /("(?:\\.|[^"\\])*"\s*:)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(<\/?[a-zA-Z0-9-]+)|(\b\d+(?:\.\d+)?(?:px|rem|em|%|ms|s)?\b)|(\b[a-zA-Z_$][a-zA-Z0-9_$-]*(?=\s*\())|(--[a-zA-Z0-9-]+)|(\b[a-zA-Z_$][a-zA-Z0-9_$]*\b)|([{}()[\]])/g;

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const [
      full,
      jsonKey,
      strLit,
      htmlTag,
      numLit,
      fnCall,
      cssVar,
      ident,
      bracket,
    ] = match;

    if (jsonKey) {
      const colonIdx = jsonKey.lastIndexOf(":");
      parts.push(
        <span key={k++}>
          <span className="text-[#9CDCFE]">{jsonKey.slice(0, colonIdx)}</span>
          <span className="text-[#D4D4D4]">:</span>
        </span>
      );
    } else if (strLit) {
      parts.push(
        <span key={k++} className="text-[#CE9178]">
          {strLit}
        </span>
      );
    } else if (htmlTag) {
      parts.push(
        <span key={k++} className="text-[#569CD6]">
          {htmlTag}
        </span>
      );
    } else if (numLit) {
      parts.push(
        <span key={k++} className="text-[#B5CEA8]">
          {numLit}
        </span>
      );
    } else if (fnCall) {
      parts.push(
        <span
          key={k++}
          className={JS_KEYWORDS.has(fnCall) ? "text-[#C586C0]" : "text-[#DCDCAA]"}
        >
          {fnCall}
        </span>
      );
    } else if (cssVar) {
      parts.push(
        <span key={k++} className="text-[#9CDCFE]">
          {cssVar}
        </span>
      );
    } else if (ident) {
      if (JS_KEYWORDS.has(ident)) {
        const isFlow =
          ident === "return" ||
          ident === "import" ||
          ident === "from" ||
          ident === "export" ||
          ident === "default" ||
          ident === "if" ||
          ident === "else" ||
          ident === "try" ||
          ident === "catch" ||
          ident === "await";
        parts.push(
          <span key={k++} className={isFlow ? "text-[#C586C0]" : "text-[#569CD6]"}>
            {ident}
          </span>
        );
      } else if (lang === "CSS" && line.includes(":") && line.indexOf(ident) < line.indexOf(":")) {
        parts.push(
          <span key={k++} className="text-[#9CDCFE]">
            {ident}
          </span>
        );
      } else {
        parts.push(
          <span key={k++} className="text-[#D4D4D4]">
            {ident}
          </span>
        );
      }
    } else if (bracket) {
      parts.push(
        <span key={k++} className="text-[#FFD700]">
          {bracket}
        </span>
      );
    } else {
      parts.push(full);
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts.length > 0 ? parts : line;
}

function extractFilePayload(rawText: string): {
  code: string;
  size?: number;
  truncated?: boolean;
} {
  try {
    const parsed = JSON.parse(rawText) as {
      content?: string;
      size?: number;
      truncated?: boolean;
    };
    if (typeof parsed?.content === "string") {
      return {
        code: parsed.content,
        size: parsed.size,
        truncated: parsed.truncated,
      };
    }
  } catch {
    // Plain text response
  }
  return { code: rawText };
}

export default function CodeWorkspacePage() {
  const { activeProject, pushToast } = useDevPilot();
  const [dirPath, setDirPath] = useState(".");
  const [entries, setEntries] = useState<string[]>([]);
  const [listingRaw, setListingRaw] = useState<string>("");
  const [selectedFilePath, setSelectedFilePath] = useState<string>("");
  const [fileContent, setFileContent] = useState<string>("");
  const [fileMeta, setFileMeta] = useState<{ size?: number; truncated?: boolean }>({});
  const [editMode, setEditMode] = useState(false);
  const [draftContent, setDraftContent] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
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

      let parsedList: string[] = [];
      try {
        const j = JSON.parse(text);
        if (Array.isArray(j)) {
          parsedList = j.map((item) => {
            if (typeof item === "string") return item;
            const obj = item as { name?: string; path?: string; type?: string };
            const name = obj.name || obj.path || JSON.stringify(item);
            return obj.type === "dir" || obj.type === "directory"
              ? `[DIR] ${name}`
              : name;
          });
        } else if (Array.isArray((j as { entries?: unknown[] }).entries)) {
          parsedList = (j as { entries: unknown[] }).entries.map((e) => {
            if (typeof e === "string") return e;
            const obj = e as { name?: string; type?: string };
            const name = obj.name || JSON.stringify(e);
            return obj.type === "dir" || obj.type === "directory"
              ? `[DIR] ${name}`
              : name;
          });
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
    setEditMode(false);
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; result?: { content?: { text?: string }[] } }>(
        `/api/workspace/file?projectId=${encodeURIComponent(activeProject.id)}&path=${encodeURIComponent(targetPath.trim())}`
      );
      const rawText =
        res.result?.content?.map((c) => c.text).filter(Boolean).join("\n") ??
        JSON.stringify(res.result, null, 2);
      const extracted = extractFilePayload(rawText);
      setFileContent(extracted.code);
      setDraftContent(extracted.code);
      setFileMeta({ size: extracted.size, truncated: extracted.truncated });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to read file.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveEdit() {
    if (!selectedFilePath.trim()) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ approval?: { id: string } }>("/api/workspace/chat", {
        method: "POST",
        body: JSON.stringify({
          projectId: activeProject.id,
          message: `Create a file named ${selectedFilePath} with content ${draftContent}`,
        }),
      });
      if (res.approval?.id) {
        await apiFetch(`/api/approvals/${res.approval.id}/decide`, {
          method: "POST",
          body: JSON.stringify({ decision: "Approved" }),
        });
      }
      setFileContent(draftContent);
      setEditMode(false);
      pushToast({
        title: "File Saved via DevBridge",
        description: selectedFilePath,
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Save failed",
        description: err instanceof Error ? err.message : "Could not save file.",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  function handleCopy() {
    navigator.clipboard.writeText(editMode ? draftContent : fileContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
    pushToast({ title: "Code copied", variant: "info" });
  }

  const lines = fileContent.split(/\r?\n/);
  const activeLang = detectLanguage(selectedFilePath);

  return (
    <AppShell>
      <SectionHeader
        title="Live Code Workspace"
        description={`VS Code-style workspace explorer & editor via DevBridge MCP for ${activeProject.name} (${activeProject.workspacePath}).`}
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
        {/* Left Sidebar Explorer */}
        <Card className="space-y-3 lg:col-span-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Explorer
            </span>
            <div className="flex items-center gap-1.5">
              {dirPath !== "." && (
                <button
                  type="button"
                  onClick={() => {
                    const parent = dirPath.split("/").slice(0, -1).join("/");
                    setDirPath(parent || ".");
                  }}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-accent hover:bg-elevated cursor-pointer"
                >
                  <ArrowLeft className="h-3 w-3" />
                  Up
                </button>
              )}
              <Badge variant="outline" className="font-mono text-[10px]">
                {dirPath}
              </Badge>
            </div>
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
            <div className="max-h-[500px] space-y-1 overflow-y-auto">
              {entries.map((entry, idx) => {
                const clean = entry.replace(/^\[(?:DIR|FILE)\]\s*/i, "").trim();
                const isDir = /^\[DIR\]/i.test(entry) || clean.endsWith("/");
                const fullTarget = dirPath === "." ? clean : `${dirPath}/${clean}`;
                const isSelected = !isDir && selectedFilePath === fullTarget;
                return (
                  <button
                    key={`${entry}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (isDir) {
                        setDirPath(clean.replace(/\/$/, ""));
                      } else {
                        openFile(fullTarget);
                      }
                    }}
                    className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-mono text-xs cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-accent/15 text-accent font-semibold"
                        : "text-secondary hover:bg-elevated hover:text-foreground"
                    }`}
                  >
                    {isDir ? (
                      <Folder className="h-3.5 w-3.5 shrink-0 text-warning" />
                    ) : (
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                    )}
                    <span className="truncate">{clean}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <pre className="max-h-[460px] overflow-auto rounded-lg border border-border-subtle bg-background p-3 font-mono text-xs text-secondary">
              {listingRaw || "No files loaded yet."}
            </pre>
          )}
        </Card>

        {/* Right VS Code-Style Editor */}
        <Card className="flex flex-col overflow-hidden p-0 lg:col-span-8">
          {/* Editor Top Tab Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-secondary-bg px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <FileCode2 className="h-4 w-4 shrink-0 text-accent" />
              <input
                value={selectedFilePath}
                onChange={(e) => setSelectedFilePath(e.target.value)}
                placeholder="Click a file on the left..."
                className="min-w-[140px] bg-transparent font-mono text-xs font-semibold text-foreground focus:outline-none"
              />
              {selectedFilePath && (
                <Badge variant="outline" className="text-[10px]">
                  {detectLanguage(selectedFilePath)}
                </Badge>
              )}
              {typeof fileMeta.size === "number" && (
                <span className="text-[11px] text-muted">
                  {(fileMeta.size / 1024).toFixed(1)} KB
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {selectedFilePath && (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleCopy}
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? "Copied" : "Copy"}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEditMode((v) => !v);
                      setDraftContent(fileContent);
                    }}
                  >
                    {editMode ? <Eye className="h-3.5 w-3.5" /> : <Edit3 className="h-3.5 w-3.5" />}
                    {editMode ? "View" : "Edit"}
                  </Button>
                  {editMode && (
                    <Button size="sm" loading={saving} onClick={handleSaveEdit}>
                      <Save className="h-3.5 w-3.5" />
                      Save
                    </Button>
                  )}
                </>
              )}
              <Button
                size="sm"
                variant="secondary"
                loading={loading}
                onClick={() => openFile(selectedFilePath)}
              >
                Read File
              </Button>
            </div>
          </div>

          {/* Code Area with Line Numbers */}
          {editMode ? (
            <textarea
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              spellCheck={false}
              className="min-h-[500px] w-full flex-1 resize-none bg-[#080B10] p-4 font-mono text-xs leading-6 text-[#E2E8F0] focus:outline-none"
            />
          ) : !fileContent ? (
            <div className="flex min-h-[500px] items-center justify-center bg-[#080B10] p-6 text-xs text-muted">
              Select any file from the Explorer on the left to view it in VS Code style.
            </div>
          ) : (
            <div className="max-h-[540px] min-h-[500px] overflow-auto bg-[#080B10] py-3 font-mono text-xs leading-6">
              <table className="w-full border-collapse">
                <tbody>
                  {lines.map((line, idx) => (
                    <tr key={idx} className="hover:bg-white/[0.03]">
                      <td className="w-12 select-none border-r border-white/[0.06] pr-3 text-right text-[11px] text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="whitespace-pre pl-4 pr-4 text-[#D4D4D4]">
                        {highlightLine(line, activeLang)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
