"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Bot,
  Link2,
  Server,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Button, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";

type DocTab = "overview" | "connect" | "workspace" | "api";

export default function DocumentationPage() {
  const { activeProject, backendHealth } = useDevPilot();
  const [docTab, setDocTab] = useState<DocTab>("overview");

  return (
    <AppShell>
      <SectionHeader
        title="DevPilot Documentation"
        description="Production guide: how the 23 specialist agents, AI Workspace, SafeGuard approvals, and DevBridge MCP work together."
        actions={
          <Badge variant={backendHealth?.ok ? "success" : "warning"} dot>
            {backendHealth?.ok ? "Production System Live" : "Backend Offline"}
          </Badge>
        }
      />

      <div className="mb-5 flex flex-wrap gap-2">
        {[
          { id: "overview", label: "Platform Overview", icon: BookOpen },
          { id: "connect", label: "Connect AI & DevBridge", icon: Link2 },
          { id: "workspace", label: "AI Workspace Guide", icon: Bot },
          { id: "api", label: "API & MCP Reference", icon: Server },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setDocTab(t.id as DocTab)}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                docTab === t.id
                  ? "bg-accent text-accent-fg font-semibold"
                  : "border border-border-subtle bg-panel text-secondary hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      <Card className="space-y-5">
        {docTab === "overview" && (
          <div className="space-y-4 text-xs leading-relaxed">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">
                How DevPilot Works (1 Orchestrator + 23 Specialist Agents)
              </h2>
              <Badge variant="accent">Active Project: {activeProject.name}</Badge>
            </div>
            <p className="text-secondary">
              DevPilot is an autonomous AI software development platform. A central
              Orchestrator analyzes your request and coordinates 23 specialized agents
              (Project Planner, Code Architect, UI/UX, Frontend, Backend, Database,
              Debugger, Testing &amp; QA, Code Reviewer, Deployment, and more) with
              real-time updates over Server-Sent Events (SSE).
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border-subtle bg-secondary-bg p-3.5 space-y-1">
                <p className="font-semibold text-foreground">1. Plan &amp; Chat</p>
                <p className="text-secondary">
                  Use <b>AI Workspace</b> directly like ChatGPT, or connect external AI
                  clients (ChatGPT, Claude, Cursor) via MCP.
                </p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-secondary-bg p-3.5 space-y-1">
                <p className="font-semibold text-foreground">2. SafeGuard Gate</p>
                <p className="text-secondary">
                  Sensitive file writes, terminal commands, and deployments always wait for
                  your explicit Approve / Reject click.
                </p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-secondary-bg p-3.5 space-y-1">
                <p className="font-semibold text-foreground">3. DevBridge Execution</p>
                <p className="text-secondary">
                  Once approved, DevBridge MCP executes real file changes and terminal
                  tests inside your authorized project folder.
                </p>
              </div>
            </div>
          </div>
        )}

        {docTab === "connect" && (
          <div className="space-y-4 text-xs leading-relaxed">
            <h2 className="text-sm font-semibold text-foreground">
              Connecting AI Providers &amp; DevBridge MCP (Zero .env Required)
            </h2>
            <div className="space-y-3">
              <div className="rounded-xl border border-border-subtle bg-secondary-bg p-3.5 space-y-1.5">
                <p className="font-semibold text-foreground">
                  A. Connect External AI (ChatGPT, Claude, Cursor)
                </p>
                <p className="text-secondary">
                  Open <b>Connect AI (/connect)</b> → click <b>Generate MCP Key</b> → copy
                  your one-click URL (<code>/mcp/dp_live_...</code>) and paste it into
                  ChatGPT Custom MCP Server or <code>mcp.json</code>.
                </p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-secondary-bg p-3.5 space-y-1.5">
                <p className="font-semibold text-foreground">
                  B. Connect DevBridge MCP Directly from Dashboard
                </p>
                <p className="text-secondary">
                  In <b>Connect AI → Option 2</b>, paste your DevBridge MCP URL
                  (<code>https://devbridge-mcp.onrender.com/mcp/c/dbk_...</code>) and
                  click <b>Save &amp; Connect DevBridge</b>. It persists in Neon PostgreSQL
                  automatically (.env remains optional fallback).
                </p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-secondary-bg p-3.5 space-y-1.5">
                <p className="font-semibold text-foreground">
                  C. Connect Free or Paid AI APIs (Provider + API Key Only)
                </p>
                <p className="text-secondary">
                  In <b>Connect AI → Option 3</b>, select any provider —{" "}
                  <b>OpenRouter, Groq, Mistral, Together AI</b> (free tiers),{" "}
                  <b>DeepSeek, OpenAI, Anthropic, Gemini</b>, or a{" "}
                  <b>Custom OpenAI-Compatible URL</b> — and paste your API key. Default
                  models and fallbacks are handled automatically.
                </p>
              </div>
            </div>
            <Link href="/connect">
              <Button size="sm">
                Open Connect AI Page
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        )}

        {docTab === "workspace" && (
          <div className="space-y-4 text-xs leading-relaxed">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-semibold text-foreground">
                Using AI Workspace Like ChatGPT + Autonomous Builder
              </h2>
            </div>
            <ul className="list-disc space-y-2 pl-5 text-secondary">
              <li>
                <b>Ask Anything:</b> Ask coding, debugging, or architecture questions and
                DevPilot replies using your connected AI provider with conversation memory.
              </li>
              <li>
                <b>Create Files &amp; Run Commands:</b> Ask{" "}
                <code>Create a file hello.txt with content Hello</code> or{" "}
                <code>Run tests</code>. DevPilot queues a SafeGuard approval right inside
                the chat — click <b>Approve &amp; Execute</b> to run it immediately via
                DevBridge.
              </li>
              <li>
                <b>Manage Chats:</b> Use <b>+ New Chat</b> to start fresh conversations,
                click any saved chat pill to switch, or click <b>×</b> /{" "}
                <b>Clear Chats</b> to delete old chats.
              </li>
              <li>
                <b>Multi-Project Isolation:</b> Switch projects from the top bar; each
                project keeps its own tasks, approvals, files, and chat sessions.
              </li>
            </ul>
            <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/10 p-3 text-success">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>
                All sensitive operations require explicit user approval, secrets are
                masked automatically, and the main Git branch stays protected.
              </span>
            </div>
          </div>
        )}

        {docTab === "api" && (
          <div className="space-y-3 text-xs">
            <h2 className="text-sm font-semibold text-foreground">
              Core Backend &amp; MCP Endpoints
            </h2>
            <div className="space-y-2">
              {[
                {
                  method: "POST",
                  path: "/mcp/:mcpKey",
                  desc: "Streamable HTTP MCP endpoint for ChatGPT, Claude, and Cursor.",
                },
                {
                  method: "POST",
                  path: "/api/workspace/chat",
                  desc: "ChatGPT-grade AI Workspace endpoint with SafeGuard + DevBridge actions.",
                },
                {
                  method: "POST",
                  path: "/api/config/devbridge",
                  desc: "Save & connect DevBridge MCP URL directly from dashboard (Neon persisted).",
                },
                {
                  method: "POST",
                  path: "/api/config/llm",
                  desc: "Configure free/paid AI provider (Groq, OpenRouter, OpenAI, Gemini, etc.).",
                },
                {
                  method: "GET",
                  path: "/api/events",
                  desc: "Real-time Server-Sent Events (SSE) stream for Live Agents, Terminal & Approvals.",
                },
              ].map((ep) => (
                <div
                  key={ep.path}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-border-subtle bg-secondary-bg p-3 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="accent" className="font-mono">
                      {ep.method}
                    </Badge>
                    <span className="font-mono font-medium text-foreground">
                      {ep.path}
                    </span>
                  </div>
                  <span className="text-secondary">{ep.desc}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    </AppShell>
  );
}
