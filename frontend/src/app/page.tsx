"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  Bot,
  BrainCircuit,
  Bug,
  CheckCircle2,
  ClipboardList,
  Code2,
  Cpu,
  Database,
  Eye,
  FileCode2,
  FileSearch,
  FlaskConical,
  GitBranch,
  Layers,
  Layout,
  Lock,
  LogOut,
  Rocket,
  Server,
  ShieldCheck,
  Terminal,
  Wrench,
  X,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { DevPilotLogo } from "@/components/ui/devpilot-logo";
import { OrchestrationHero } from "@/components/landing/orchestration-hero";
import { useDevPilot } from "@/context/devpilot-context";

const AGENT_LOOP = [
  {
    id: "perceive",
    step: "01",
    title: "Perceive Context",
    color: "text-accent border-accent/40 bg-accent/10",
    icon: Eye,
    summary:
      "Reads repository structure, framework config, git branch, and project-scoped memory before touching any file.",
    trace:
      "devpilot_analyze_project -> Detected Next.js 16 + Express + Supabase PostgreSQL",
  },
  {
    id: "reason",
    step: "02",
    title: "Reason & Plan",
    color: "text-ai border-ai/40 bg-ai/10",
    icon: BrainCircuit,
    summary:
      "Breaks the goal into dependency-ordered tasks and selects only the specialist agents required.",
    trace:
      "Orchestrator -> Delegating TSK-103 (Debugger) -> TSK-104 (Backend) -> TSK-106 (QA)",
  },
  {
    id: "act",
    step: "03",
    title: "Act via SafeGuard + MCP",
    color: "text-handoff border-handoff/40 bg-handoff/10",
    icon: Wrench,
    summary:
      "Proposes diffs or commands through SafeGuard. Nothing writes or runs until you approve.",
    trace:
      "SafeGuard -> Holding APR-301 (stripe-webhook.ts) for explicit user approval",
  },
  {
    id: "verify",
    step: "04",
    title: "Verify & Report",
    color: "text-success border-success/40 bg-success/10",
    icon: CheckCircle2,
    summary:
      "Executes Vitest, Playwright, and Code Review checks. Never claims success without verification.",
    trace:
      "Testing Agent -> 18/18 checks passed • RunLog updated with audit trail",
  },
];

const SHOWCASE_AGENTS = [
  {
    id: "planner",
    name: "Project Planner",
    icon: ClipboardList,
    state: "Active",
    responsibility: "Turns natural-language goals into scoped milestones & folder structures.",
    capabilities: ["Requirement Analysis", "Task Dependencies", "Stack Selection"],
    exampleTask: "Break down an appointment booking app into 6 sprint tasks.",
  },
  {
    id: "architect",
    name: "Code Architect",
    icon: Layers,
    state: "Idle",
    responsibility: "Designs modular boundaries, API contracts, and system architecture.",
    capabilities: ["API Contracts", "Module Boundaries", "Risk Mitigation"],
    exampleTask: "Define REST endpoints & auth middleware separation.",
  },
  {
    id: "uiux",
    name: "UI/UX Agent",
    icon: Layout,
    state: "Active",
    responsibility: "Specifies responsive layouts, typography, accessibility, and interaction states.",
    capabilities: ["Design Systems", "WCAG Contrast", "State Specs"],
    exampleTask: "Design loading, empty, and error states for CheckoutSummary.",
  },
  {
    id: "frontend",
    name: "Frontend Agent",
    icon: Code2,
    state: "Active",
    responsibility: "Builds React, Next.js, and Tailwind interfaces with clean state handling.",
    capabilities: ["Next.js / React", "Forms & Validation", "API Wiring"],
    exampleTask: "Prevent double-submit on payment button with loading guard.",
  },
  {
    id: "backend",
    name: "Backend Agent",
    icon: Server,
    state: "Active",
    responsibility: "Implements server logic, authentication, validation, and webhook handlers.",
    capabilities: ["Node / FastAPI", "Auth & RBAC", "Error Handling"],
    exampleTask: "Configure raw body parsing for Stripe HMAC webhook verification.",
  },
  {
    id: "database",
    name: "Database Agent",
    icon: Database,
    state: "Idle",
    responsibility: "Designs PostgreSQL schemas, RLS policies, indexes, and safe migrations.",
    capabilities: ["PostgreSQL", "RLS Policies", "Query Indexing"],
    exampleTask: "Create composite index on orders(user_id, created_at).",
  },
  {
    id: "debugger",
    name: "Debugger Agent",
    icon: Bug,
    state: "Active",
    responsibility: "Traces stack traces and terminal logs to isolate root causes.",
    capabilities: ["Stack Traces", "Root Cause Analysis", "Fix Proposals"],
    exampleTask: "Diagnose HTTP 400 Stripe signature verification mismatch.",
  },
  {
    id: "testing",
    name: "Testing Agent",
    icon: FlaskConical,
    state: "Idle",
    responsibility: "Writes and executes Vitest, Playwright, and Pytest verification suites.",
    capabilities: ["Unit Tests", "Playwright E2E", "Regression Reports"],
    exampleTask: "Run checkout integration suite after webhook fix.",
  },
  {
    id: "reviewer",
    name: "Code Reviewer",
    icon: FileSearch,
    state: "Idle",
    responsibility: "Inspects diffs for bugs, security risks, and unintended edits.",
    capabilities: ["Diff Review", "Bug Detection", "Convention Audit"],
    exampleTask: "Verify patch only modifies stripe-webhook.ts.",
  },
  {
    id: "deploy",
    name: "Deployment Agent",
    icon: Rocket,
    state: "Idle",
    responsibility: "Validates builds and environment config for Vercel/Render releases.",
    capabilities: ["Build Checks", "Env Validation", "Rollback Plans"],
    exampleTask: "Prepare preview build and hold production for user approval.",
  },
];

const LIFECYCLE = [
  "Plan",
  "Architect",
  "Design",
  "Develop",
  "Integrate",
  "Debug",
  "Test",
  "Review",
  "Document",
  "Deploy",
];

export default function LandingPage() {
  const { mockUser, logoutUser } = useDevPilot();
  const [selectedAgent, setSelectedAgent] = useState<(typeof SHOWCASE_AGENTS)[number] | null>(
    SHOWCASE_AGENTS[0]
  );
  const [loopIndex, setLoopIndex] = useState(0);

  useEffect(() => {
    const t = setInterval(() => {
      setLoopIndex((i) => (i + 1) % AGENT_LOOP.length);
    }, 3200);
    return () => clearInterval(t);
  }, []);

  const activeLoop = AGENT_LOOP[loopIndex];

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-background text-foreground bg-grid-subtle hero-spotlight">
      {/* Top Navigation (Fixed so it stays pinned on all mobile & desktop browsers) */}
      <header className="fixed inset-x-0 top-0 z-40 border-b border-border-subtle bg-panel/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <DevPilotLogo size={28} />
            <span className="text-sm font-semibold tracking-tight">DevPilot</span>
          </Link>

          <nav className="hidden items-center gap-6 text-xs font-medium text-secondary md:flex">
            <a href="#product" className="hover:text-foreground transition-colors">
              Product
            </a>
            <a href="#anatomy" className="hover:text-foreground transition-colors">
              How Agents Think
            </a>
            <a href="#agents" className="hover:text-foreground transition-colors">
              Agents
            </a>
            <a href="#security" className="hover:text-foreground transition-colors">
              Security
            </a>
            <Link href="/documentation" className="hover:text-foreground transition-colors">
              Documentation
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            {mockUser.signedIn ? (
              <>
                <Link href="/dashboard">
                  <Button size="sm">
                    Dashboard
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
                <Button variant="ghost" size="sm" onClick={logoutUser} title="Logout">
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </Button>
              </>
            ) : (
              <>
                <Link href="/auth">
                  <Button variant="ghost" size="sm">
                    Sign in
                  </Button>
                </Link>
                <Link href="/auth">
                  <Button size="sm">
                    Get Started
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-16 px-4 pt-24 pb-10 sm:px-6 sm:pt-28 sm:pb-14">
        {/* Section 1 — Hero */}
        <section id="product" className="space-y-10">
          <div className="mx-auto max-w-3xl space-y-5 text-center">
            <Badge variant="accent" dot>
              AI Development Orchestration Platform
            </Badge>
            <h1 className="text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-5xl sm:leading-[1.1]">
              Your AI Development Team. One Intelligent System.
            </h1>
            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-secondary sm:text-base">
              From your first idea to production deployment, DevPilot orchestrates
              specialized AI agents to plan, build, debug, test and ship software.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link href={mockUser.signedIn ? "/workspace" : "/auth"}>
                <Button size="lg">
                  Start Building
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href="#agents">
                <Button variant="secondary" size="lg">
                  Explore the Agents
                </Button>
              </a>
            </div>
          </div>

          <OrchestrationHero />
        </section>

        {/* New Section — Inside an AI Agent: How It Thinks & Acts */}
        <section id="anatomy" className="space-y-6">
          <div className="max-w-2xl">
            <Badge variant="ai" dot className="mb-2">
              Agent Anatomy
            </Badge>
            <h2 className="text-2xl font-semibold tracking-[-0.02em]">
              Inside an AI Agent: How It Thinks &amp; Acts
            </h2>
            <p className="mt-1 text-sm text-secondary">
              Unlike a single-prompt chatbot, each DevPilot agent runs a structured
              cognitive loop with explicit tool permissions and verification.
            </p>
          </div>

          <div className="grid min-w-0 gap-4 lg:grid-cols-12">
            <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:col-span-7">
              {AGENT_LOOP.map((item, idx) => {
                const Icon = item.icon;
                const isActive = loopIndex === idx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLoopIndex(idx)}
                    className={`surface-card flex flex-col justify-between rounded-xl p-4 text-left transition-all cursor-pointer ${
                      isActive
                        ? "border-accent bg-elevated"
                        : "hover:border-border-strong"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${item.color}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="font-mono text-xs text-muted">{item.step}</span>
                    </div>
                    <div className="mt-3">
                      <h3 className="text-sm font-semibold text-foreground">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-secondary">
                        {item.summary}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <Card className="flex min-w-0 flex-col justify-between space-y-4 lg:col-span-5">
              <div className="min-w-0 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Live Cognitive Trace (Demo)
                  </span>
                  <Badge variant="accent" dot>
                    Step {activeLoop.step}
                  </Badge>
                </div>
                <h3 className="text-base font-semibold text-foreground">
                  {activeLoop.title}
                </h3>
                <p className="text-xs leading-relaxed text-secondary">
                  {activeLoop.summary}
                </p>
                <motion.pre
                  key={activeLoop.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-border-subtle bg-background p-3.5 font-mono text-xs text-accent sm:whitespace-pre"
                >
                  {activeLoop.trace}
                </motion.pre>
              </div>
              <p className="text-[11px] text-muted">
                Click any step on the left to inspect how an agent moves from context to verified execution.
              </p>
            </Card>
          </div>
        </section>

        {/* Section 3 — Meet Your AI Agents */}
        <section id="agents" className="space-y-6">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-2xl font-semibold tracking-[-0.02em]">
                Meet Your Specialist AI Team
              </h2>
              <p className="mt-1 text-sm text-secondary">
                Click any specialist to inspect its capabilities and example task.
              </p>
            </div>
            <Link href="/agents" className="text-xs font-medium text-accent hover:underline">
              View all 23 agents in workspace →
            </Link>
          </div>

          <div className="grid min-w-0 gap-6 lg:grid-cols-12">
            <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:col-span-8">
              {SHOWCASE_AGENTS.map((agent) => {
                const Icon = agent.icon;
                const isSelected = selectedAgent?.id === agent.id;
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => setSelectedAgent(agent)}
                    className={`surface-card flex items-start gap-3 rounded-xl p-3.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? "border-accent bg-elevated"
                        : "hover:border-border-strong"
                    }`}
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/12 text-accent">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          {agent.name}
                        </span>
                        <Badge
                          variant={agent.state === "Active" ? "accent" : "outline"}
                          dot={agent.state === "Active"}
                        >
                          {agent.state}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-secondary line-clamp-2">
                        {agent.responsibility}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <Card className="h-fit min-w-0 space-y-4 lg:col-span-4">
              {selectedAgent ? (
                <>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-accent">
                        <selectedAgent.icon className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold">{selectedAgent.name}</h3>
                        <span className="text-[11px] text-muted">Specialist Role</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedAgent(null)}
                      aria-label="Close agent detail"
                      className="text-muted hover:text-foreground lg:hidden"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-secondary">
                    {selectedAgent.responsibility}
                  </p>
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Capabilities
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedAgent.capabilities.map((cap) => (
                        <Badge key={cap} variant="outline">
                          {cap}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border-subtle bg-secondary-bg p-3 text-xs">
                    <p className="font-semibold text-foreground">Example Task</p>
                    <p className="mt-1 text-secondary">{selectedAgent.exampleTask}</p>
                  </div>
                </>
              ) : (
                <p className="text-xs text-secondary">
                  Select an agent to view its role and capabilities.
                </p>
              )}
            </Card>
          </div>
        </section>

        {/* Section 4 — Complete Development Lifecycle */}
        <section id="capabilities" className="space-y-5">
          <div>
            <h2 className="text-2xl font-semibold tracking-[-0.02em]">
              Complete Development Lifecycle
            </h2>
            <p className="mt-1 text-sm text-secondary">
              Only the specialists needed for your request are activated.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {LIFECYCLE.map((phase, idx) => (
              <div
                key={phase}
                className="surface-card flex items-center justify-between rounded-xl px-3.5 py-3"
              >
                <span className="text-xs font-semibold text-foreground">{phase}</span>
                <span className="font-mono text-[11px] text-accent">
                  {String(idx + 1).padStart(2, "0")}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Section 5 — Real Development Workspace Preview */}
        <section className="space-y-5">
          <div>
            <h2 className="text-2xl font-semibold tracking-[-0.02em]">
              Real Development Workspace
            </h2>
            <p className="mt-1 text-sm text-secondary">
              Inspect files, monitor agent progress, review diffs, check terminal output, and approve changes in one place.
            </p>
          </div>
          <div className="surface-card overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-secondary-bg px-4 py-2.5 text-xs">
              <div className="flex min-w-0 items-center gap-2 font-mono text-secondary">
                <FileCode2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span className="truncate">shopsphere-web / src / routes / stripe-webhook.ts</span>
              </div>
              <Badge variant="warning" dot>
                Approval Requested (APR-301)
              </Badge>
            </div>
            <div className="grid min-w-0 divide-y divide-border-subtle lg:grid-cols-12 lg:divide-x lg:divide-y-0">
              <div className="min-w-0 space-y-2 p-4 text-xs lg:col-span-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                  Explorer &amp; Agents
                </p>
                <div className="space-y-1 font-mono text-secondary">
                  <p className="text-foreground">src/routes/stripe-webhook.ts</p>
                  <p>src/components/CheckoutButton.tsx</p>
                  <p>src/server.ts</p>
                </div>
                <div className="border-t border-border-subtle pt-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span>Debugger</span>
                    <Badge variant="success">Done</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Backend</span>
                    <Badge variant="warning">Approval</Badge>
                  </div>
                </div>
              </div>

              <div className="min-w-0 max-w-full overflow-x-auto bg-background/50 p-4 font-mono text-xs leading-6 lg:col-span-6">
                <p className="text-error">- router.post(&quot;/stripe&quot;, express.json(), handleWebhook);</p>
                <p className="text-success">+ router.post(</p>
                <p className="text-success">+   &quot;/stripe&quot;,</p>
                <p className="text-success">+   express.raw(&#123; type: &quot;application/json&quot; &#125;),</p>
                <p className="text-success">+   handleWebhook</p>
                <p className="text-success">+ );</p>
              </div>

              <div className="min-w-0 space-y-3 p-4 text-xs lg:col-span-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                  Terminal &amp; Approval
                </p>
                <div className="rounded-lg border border-border-subtle bg-background p-2.5 font-mono text-[11px] text-secondary">
                  <p>$ vitest run checkout</p>
                  <p className="text-error">2 failed (HTTP 400)</p>
                </div>
                <Link href="/approvals">
                  <Button size="sm" variant="secondary" className="w-full">
                    Open Interactive Workspace
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Section 6 & 7 — DevBridge Integration + Security */}
        <section id="security" className="grid min-w-0 gap-6 lg:grid-cols-2">
          <Card className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-accent" />
                <h2 className="text-base font-semibold">DevBridge MCP Architecture</h2>
              </div>
              <Badge variant="accent" dot>
                Companion Tool
              </Badge>
            </div>
            <p className="text-xs leading-relaxed text-secondary">
              DevBridge MCP is our companion local execution tool built for direct,
              permission-gated file writes, terminal commands, and repository inspection.
              DevPilot never bypasses it — every approved operation flows through
              SafeGuard straight to your authorized DevBridge workspace.
            </p>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-secondary-bg p-3.5 font-mono text-xs">
              <span className="text-accent">DevPilot Intelligence</span>
              <span className="text-muted">→</span>
              <span className="text-warning">SafeGuard</span>
              <span className="text-muted">→</span>
              <span className="text-handoff">DevBridge MCP</span>
              <span className="text-muted">→</span>
              <span className="text-success">Authorized Workspace</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-muted">
                Need local PC file &amp; terminal execution? Pair DevBridge in 1 click.
              </span>
              <a
                href="https://devbridge-mcp.onrender.com/"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button size="sm" variant="secondary">
                  Open DevBridge MCP
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </a>
            </div>
          </Card>

          <Card className="min-w-0 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-success" />
              <h2 className="text-base font-semibold">Security &amp; Control</h2>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
              {[
                { icon: Lock, text: "Read-only by default" },
                { icon: CheckCircle2, text: "Approval before sensitive ops" },
                { icon: Terminal, text: "Workspace path restrictions" },
                { icon: ShieldCheck, text: "Automatic secret protection" },
                { icon: Activity, text: "Complete audit history" },
                { icon: GitBranch, text: "Protected main Git branch" },
              ].map((s) => (
                <div
                  key={s.text}
                  className="flex items-center gap-2 rounded-lg border border-border-subtle bg-secondary-bg px-3 py-2"
                >
                  <s.icon className="h-3.5 w-3.5 shrink-0 text-success" />
                  <span className="text-foreground">{s.text}</span>
                </div>
              ))}
            </div>
          </Card>
        </section>

        {/* Section 8 — Final CTA */}
        <section className="surface-card rounded-2xl p-8 text-center sm:p-12">
          <div className="mx-auto max-w-xl space-y-4">
            <Bot className="mx-auto h-7 w-7 text-accent" />
            <h2 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
              Stop Managing Every Development Step. Start Building.
            </h2>
            <p className="text-sm text-secondary">
              Your development workflow, coordinated by one intelligent AI system.
            </p>
            <div className="pt-2">
              <Link href={mockUser.signedIn ? "/workspace" : "/auth"}>
                <Button size="lg">
                  Get Started with DevPilot
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
