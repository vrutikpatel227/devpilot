"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  Folder,
  GitCompare,
  Terminal,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Card, SectionHeader } from "@/components/ui/primitives";
import { MOCK_FILE_TREE } from "@/data/mock-data";
import { MockFileNode } from "@/types/devpilot";
import { useDevPilot } from "@/context/devpilot-context";

function flattenFiles(nodes: MockFileNode[]): MockFileNode[] {
  const out: MockFileNode[] = [];
  for (const n of nodes) {
    if (n.type === "file") out.push(n);
    if (n.children) out.push(...flattenFiles(n.children));
  }
  return out;
}

function NumberedCodeBlock({ code }: { code: string }) {
  const lines = code.split("\n");
  return (
    <div className="overflow-x-auto font-mono text-xs leading-6">
      {lines.map((line, idx) => (
        <div key={idx} className="flex hover:bg-elevated/40 px-2 rounded">
          <span className="w-9 shrink-0 select-none pr-3 text-right text-muted">
            {idx + 1}
          </span>
          <span className="whitespace-pre text-foreground">{line || " "}</span>
        </div>
      ))}
    </div>
  );
}

export default function CodeWorkspacePage() {
  const { activeProject } = useDevPilot();
  const allFiles = flattenFiles(MOCK_FILE_TREE);
  const [selectedFile, setSelectedFile] = useState<MockFileNode>(allFiles[0]);
  const [tab, setTab] = useState<"code" | "diff" | "terminal">("code");
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    "f-src": true,
    "f-routes": true,
    "f-components": true,
  });

  function toggleFolder(id: string) {
    setExpandedFolders((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function renderTree(nodes: MockFileNode[], depth = 0) {
    return nodes.map((node) => {
      if (node.type === "folder") {
        const open = !!expandedFolders[node.id];
        return (
          <div key={node.id}>
            <button
              type="button"
              onClick={() => toggleFolder(node.id)}
              style={{ paddingLeft: `${depth * 12 + 8}px` }}
              className="flex w-full items-center gap-1.5 rounded-md py-1.5 pr-2 text-left text-xs text-secondary hover:bg-elevated hover:text-foreground cursor-pointer"
            >
              {open ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              )}
              <Folder className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span className="truncate">{node.name}</span>
            </button>
            {open && node.children && renderTree(node.children, depth + 1)}
          </div>
        );
      }
      const isSelected = selectedFile.id === node.id;
      return (
        <button
          key={node.id}
          type="button"
          onClick={() => setSelectedFile(node)}
          style={{ paddingLeft: `${depth * 12 + 22}px` }}
          className={`flex w-full items-center justify-between rounded-md py-1.5 pr-2 text-left text-xs cursor-pointer ${
            isSelected
              ? "bg-elevated text-foreground font-medium"
              : "text-secondary hover:bg-elevated/60 hover:text-foreground"
          }`}
        >
          <span className="flex items-center gap-1.5 truncate">
            <FileCode2
              className={`h-3.5 w-3.5 shrink-0 ${
                isSelected ? "text-accent" : "text-muted"
              }`}
            />
            <span className="truncate">{node.name}</span>
          </span>
          {node.modified && (
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-warning"
              title="Modified"
            />
          )}
        </button>
      );
    });
  }

  return (
    <AppShell>
      <SectionHeader
        title="Code Workspace"
        description={`Simulated DevBridge file explorer, code viewer, diff inspector, and terminal output for ${activeProject.name}.`}
        actions={
          <Badge variant="outline" className="font-mono text-[11px]">
            {activeProject.workspacePath}
          </Badge>
        }
      />

      <div className="grid gap-4 lg:grid-cols-4">
        {/* File Explorer */}
        <Card className="p-3 lg:col-span-1">
          <div className="mb-2 flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Explorer
            </span>
            <Badge variant="warning" className="text-[10px]">
              Read-Only Mock
            </Badge>
          </div>
          <div className="space-y-0.5">{renderTree(MOCK_FILE_TREE)}</div>
        </Card>

        {/* Viewer / Diff / Terminal */}
        <Card className="flex min-h-[540px] flex-col p-0 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-medium text-foreground">
                {selectedFile.path}
              </span>
              {selectedFile.modified && (
                <Badge variant="warning" dot>
                  Pending SafeGuard Approval
                </Badge>
              )}
            </div>

            <div className="flex gap-1 rounded-lg border border-border-subtle bg-elevated p-0.5">
              <button
                onClick={() => setTab("code")}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                  tab === "code" ? "bg-panel text-foreground shadow-xs" : "text-secondary"
                }`}
              >
                Code
              </button>
              <button
                onClick={() => setTab("diff")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                  tab === "diff" ? "bg-panel text-foreground shadow-xs" : "text-secondary"
                }`}
              >
                <GitCompare className="h-3 w-3" />
                Diff
              </button>
              <button
                onClick={() => setTab("terminal")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                  tab === "terminal"
                    ? "bg-panel text-foreground shadow-xs"
                    : "text-secondary"
                }`}
              >
                <Terminal className="h-3 w-3" />
                Terminal
              </button>
            </div>
          </div>

          <motion.div
            key={`${selectedFile.id}-${tab}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25 }}
            className="flex-1 overflow-auto bg-background/40 p-3"
          >
            {tab === "code" && (
              <NumberedCodeBlock code={selectedFile.content ?? ""} />
            )}

            {tab === "diff" && (
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-error/25 bg-error/5 p-3">
                  <p className="mb-2 text-[11px] font-semibold text-error">
                    Original (Workspace)
                  </p>
                  <NumberedCodeBlock
                    code={
                      selectedFile.originalContent ?? selectedFile.content ?? ""
                    }
                  />
                </div>
                <div className="rounded-lg border border-success/25 bg-success/5 p-3">
                  <p className="mb-2 text-[11px] font-semibold text-success">
                    Proposed (DevPilot Patch)
                  </p>
                  <NumberedCodeBlock code={selectedFile.content ?? ""} />
                </div>
              </div>
            )}

            {tab === "terminal" && (
              <div className="rounded-lg border border-border-subtle bg-background p-4 font-mono text-xs leading-6 text-secondary">
                <p className="text-muted">
                  $ devbridge exec --workspace {activeProject.workspacePath} -- pnpm test
                </p>
                <p className="text-foreground">&gt; shopsphere-web@1.4.0 test</p>
                <p className="text-success">
                  ✓ tests/catalog.unit.test.ts (42 tests) 1.9s
                </p>
                <p className="text-error">
                  ✕ tests/checkout.integration.test.ts (16 passed, 2 failed)
                </p>
                <p className="mt-2 text-warning">
                  [Phase 1 Mock Terminal] Real command execution via DevBridge MCP
                  will be enabled in Phase 2 after SafeGuard approval.
                </p>
              </div>
            )}
          </motion.div>
        </Card>
      </div>
    </AppShell>
  );
}
