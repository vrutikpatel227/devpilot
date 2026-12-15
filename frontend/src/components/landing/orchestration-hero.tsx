"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  Bug,
  CheckCircle2,
  ClipboardList,
  Code2,
  Cpu,
  Database,
  FileSearch,
  FlaskConical,
  Layers,
  Layout,
  Pause,
  Play,
  Rocket,
  RotateCcw,
  Server,
} from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import { DevPilotLogo } from "@/components/ui/devpilot-logo";

type NodeState = "idle" | "thinking" | "active" | "handoff" | "completed";

interface AgentNode {
  id: string;
  label: string;
  role: string;
  x: number;
  y: number;
  icon: React.ComponentType<{ className?: string }>;
}

const AGENT_NODES: AgentNode[] = [
  { id: "planner", label: "Project Planner", role: "Milestones & Scope", x: 18, y: 18, icon: ClipboardList },
  { id: "architect", label: "Code Architect", role: "System & API Design", x: 50, y: 11, icon: Layers },
  { id: "uiux", label: "UI/UX Agent", role: "Design & Accessibility", x: 82, y: 18, icon: Layout },
  { id: "frontend", label: "Frontend Agent", role: "React & Client State", x: 87, y: 47, icon: Code2 },
  { id: "backend", label: "Backend Agent", role: "APIs & Auth Logic", x: 82, y: 76, icon: Server },
  { id: "database", label: "Database Agent", role: "PostgreSQL & RLS", x: 50, y: 89, icon: Database },
  { id: "debugger", label: "Debugger", role: "Root Cause Analysis", x: 18, y: 76, icon: Bug },
  { id: "testing", label: "Testing Agent", role: "Vitest & Playwright", x: 13, y: 47, icon: FlaskConical },
  { id: "reviewer", label: "Code Reviewer", role: "Diff & Quality Gate", x: 31, y: 89, icon: FileSearch },
  { id: "deploy", label: "Deployment Agent", role: "Build & Release", x: 69, y: 89, icon: Rocket },
];

interface StageSpec {
  stage: number;
  title: string;
  coreStatus: string;
  coreThought: string;
  nodeStates: Record<string, NodeState>;
  handoffs: { from: string; to: string; message: string }[];
  updates: string[];
}

const STAGES: StageSpec[] = [
  {
    stage: 1,
    title: "User Request",
    coreStatus: "Listening",
    coreThought: 'Received prompt: "Build a full-stack appointment booking application."',
    nodeStates: {},
    handoffs: [],
    updates: [
      'Prompt: "Build a full-stack appointment booking application."',
      "DevPilot Core initializes project-scoped context.",
    ],
  },
  {
    stage: 2,
    title: "Request Analysis",
    coreStatus: "Thinking",
    coreThought: "Extracting entities (users, doctors, slots), auth boundaries & UI flows...",
    nodeStates: {
      planner: "thinking",
      architect: "thinking",
    },
    handoffs: [],
    updates: [
      "Understanding requirements...",
      "Selecting Next.js, REST API, and PostgreSQL schema.",
    ],
  },
  {
    stage: 3,
    title: "Task Planning & Handoff",
    coreStatus: "Delegating",
    coreThought: "Project Planner hands off milestone graph to Code Architect.",
    nodeStates: {
      planner: "handoff",
      architect: "active",
    },
    handoffs: [
      {
        from: "planner",
        to: "architect",
        message: "6 milestones & 3 core entities ready for architecture",
      },
    ],
    updates: [
      "Requirements analyzed.",
      "Project architecture prepared.",
      "Implementation plan created.",
    ],
  },
  {
    stage: 4,
    title: "Specialist Collaboration",
    coreStatus: "Orchestrating",
    coreThought: "UI/UX, Frontend, Backend & Database agents collaborating in parallel.",
    nodeStates: {
      planner: "completed",
      architect: "completed",
      uiux: "active",
      frontend: "handoff",
      backend: "handoff",
      database: "active",
    },
    handoffs: [
      {
        from: "backend",
        to: "frontend",
        message: "OpenAPI /api/appointments contract shared",
      },
      {
        from: "backend",
        to: "database",
        message: "Requesting slots & bookings SQL migration",
      },
    ],
    updates: [
      "UI/UX Agent: Designing application screens.",
      "Frontend Agent: Building interface components.",
      "Backend Agent: Preparing API architecture.",
      "Database Agent: Designing database schema.",
    ],
  },
  {
    stage: 5,
    title: "Development & Diagnostics",
    coreStatus: "Verifying",
    coreThought: "Debugger inspects edge-case double-booking race condition.",
    nodeStates: {
      planner: "completed",
      architect: "completed",
      uiux: "completed",
      frontend: "completed",
      backend: "completed",
      database: "completed",
      debugger: "thinking",
    },
    handoffs: [],
    updates: [
      "Booking UI, API, and schema implemented.",
      "Debugger: Checking slot concurrency & validation paths.",
    ],
  },
  {
    stage: 6,
    title: "Testing & Code Review",
    coreStatus: "Validating",
    coreThought: "Testing Agent & Code Reviewer verify build and diff quality.",
    nodeStates: {
      planner: "completed",
      architect: "completed",
      uiux: "completed",
      frontend: "completed",
      backend: "completed",
      database: "completed",
      debugger: "completed",
      testing: "handoff",
      reviewer: "active",
    },
    handoffs: [
      {
        from: "testing",
        to: "reviewer",
        message: "Build passed • 18/18 Vitest & Playwright checks green",
      },
    ],
    updates: ["Build completed.", "Tests passed.", "Code review completed."],
  },
  {
    stage: 7,
    title: "Completion & Approval Gate",
    coreStatus: "Completed",
    coreThought: "Workflow complete. Deployment Agent awaits SafeGuard approval.",
    nodeStates: {
      planner: "completed",
      architect: "completed",
      uiux: "completed",
      frontend: "completed",
      backend: "completed",
      database: "completed",
      debugger: "completed",
      testing: "completed",
      reviewer: "completed",
      deploy: "thinking",
    },
    handoffs: [],
    updates: [
      "Development workflow completed.",
      "Deployment Agent standing by for SafeGuard approval.",
    ],
  },
];

const STATE_STYLES: Record<
  NodeState,
  { border: string; bg: string; text: string; stroke: string; label: string }
> = {
  idle: {
    border: "border-white/[0.06]",
    bg: "bg-panel/80 opacity-65 hover:opacity-100",
    text: "text-muted",
    stroke: "rgba(255,255,255,0.08)",
    label: "Idle",
  },
  thinking: {
    border: "border-ai/60",
    bg: "bg-elevated shadow-[0_0_20px_-6px_rgba(255,176,32,0.35)]",
    text: "text-ai",
    stroke: "#FFB020",
    label: "Thinking",
  },
  active: {
    border: "border-accent/70",
    bg: "bg-elevated shadow-[0_0_20px_-6px_rgba(0,229,195,0.35)]",
    text: "text-accent",
    stroke: "#00E5C3",
    label: "Active",
  },
  handoff: {
    border: "border-handoff/70",
    bg: "bg-elevated shadow-[0_0_20px_-6px_rgba(255,122,69,0.35)]",
    text: "text-handoff",
    stroke: "#FF7A45",
    label: "Handoff",
  },
  completed: {
    border: "border-success/45",
    bg: "bg-panel",
    text: "text-success",
    stroke: "rgba(16,217,129,0.5)",
    label: "Done",
  },
};

function curvedPath(x1: number, y1: number, x2: number, y2: number): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const cx = mx - dy * 0.14;
  const cy = my + dx * 0.14;
  return `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
}

export function OrchestrationHero() {
  const [stageIndex, setStageIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inspectedNodeId, setInspectedNodeId] = useState<string | null>(null);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setStageIndex((prev) => (prev + 1) % STAGES.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [paused]);

  const current = STAGES[stageIndex];
  const inspectedNode = AGENT_NODES.find((n) => n.id === inspectedNodeId);
  const inspectedState: NodeState = inspectedNode
    ? current.nodeStates[inspectedNode.id] ?? "idle"
    : "idle";

  return (
    <div className="surface-card overflow-hidden rounded-2xl">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-secondary-bg/90 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-accent/15 text-accent">
              <Bot className="h-3.5 w-3.5" />
            </span>
            <span className="text-xs font-semibold tracking-tight text-foreground">
              DevPilot Core Orchestration
            </span>
          </div>
          <div className="hidden items-center gap-3 text-[11px] sm:flex">
            <span className="inline-flex items-center gap-1.5 text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Active
            </span>
            <span className="inline-flex items-center gap-1.5 text-ai">
              <span className="h-1.5 w-1.5 rounded-full bg-ai" /> Thinking
            </span>
            <span className="inline-flex items-center gap-1.5 text-handoff">
              <span className="h-1.5 w-1.5 rounded-full bg-handoff" /> Handoff
            </span>
            <span className="inline-flex items-center gap-1.5 text-success">
              <span className="h-1.5 w-1.5 rounded-full bg-success" /> Done
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="mr-1.5 font-mono text-[11px] text-muted">
            Stage {current.stage}/7
          </span>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Play animation" : "Pause animation"}
            className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border-subtle bg-elevated px-2.5 text-[11px] font-medium text-secondary hover:border-border-strong hover:text-foreground cursor-pointer"
          >
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            {paused ? "Play" : "Pause"}
          </button>
          <button
            type="button"
            onClick={() => {
              setStageIndex(0);
              setPaused(false);
            }}
            aria-label="Replay animation"
            className="inline-flex h-7 items-center justify-center rounded-lg border border-border-subtle bg-elevated px-2 text-[11px] text-secondary hover:border-border-strong hover:text-foreground cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Progress Track */}
      <div className="h-0.5 w-full bg-elevated">
        <motion.div
          className="h-full bg-accent"
          animate={{ width: `${(current.stage / STAGES.length) * 100}%` }}
          transition={{ duration: 0.4, ease: "easeOut" }}
        />
      </div>

      <div className="grid lg:grid-cols-12">
        {/* Mobile Responsive Orchestration View (<640px) */}
        <div className="space-y-3 bg-background/70 p-4 sm:hidden">
          <div className="surface-card flex items-center justify-between rounded-xl border-accent/45 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <DevPilotLogo size={26} />
              <div>
                <p className="font-mono text-[11px] font-semibold text-foreground">
                  DEVPILOT CORE
                </p>
                <p className="text-[10px] font-medium text-accent">
                  {current.coreStatus}
                </p>
              </div>
            </div>
            <Badge variant="accent" dot>
              Stage {current.stage}/7
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {AGENT_NODES.map((node) => {
              const Icon = node.icon;
              const state: NodeState = current.nodeStates[node.id] ?? "idle";
              const st = STATE_STYLES[state];
              const isInspected = inspectedNodeId === node.id;
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() =>
                    setInspectedNodeId(isInspected ? null : node.id)
                  }
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                    st.border
                  } ${st.bg} ${isInspected ? "ring-2 ring-accent/60" : ""}`}
                >
                  {state === "completed" ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
                  ) : (
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${st.text}`} />
                  )}
                  <span className="truncate text-[11px] font-medium text-foreground">
                    {node.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Desktop & Tablet Orbital Network Canvas (>=640px) */}
        <div
          className="relative hidden h-[450px] overflow-hidden bg-background/80 sm:block lg:col-span-8"
          style={{
            backgroundImage:
              "radial-gradient(circle at 50% 50%, rgba(0,229,195,0.07) 0%, transparent 62%)",
          }}
        >
          {/* Subtle Concentric Orbital Rings */}
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 80, repeat: Infinity, ease: "linear" }}
            className="pointer-events-none absolute left-1/2 top-1/2 h-[270px] w-[270px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-white/[0.06]"
          />
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.035]" />

          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            {/* Curved Bezier Paths from Core */}
            {AGENT_NODES.map((node) => {
              const state: NodeState = current.nodeStates[node.id] ?? "idle";
              const st = STATE_STYLES[state];
              const isMoving =
                state === "active" || state === "thinking" || state === "handoff";
              const d = curvedPath(50, 50, node.x, node.y);
              return (
                <g key={node.id}>
                  <path
                    d={d}
                    fill="none"
                    stroke={st.stroke}
                    strokeWidth={isMoving ? "0.42" : "0.22"}
                    strokeOpacity={state === "idle" ? 0.5 : 0.75}
                  />
                  {isMoving && (
                    <motion.path
                      d={d}
                      fill="none"
                      stroke={st.stroke}
                      strokeWidth="0.6"
                      strokeDasharray="2.5 5"
                      initial={{ strokeDashoffset: 15 }}
                      animate={{ strokeDashoffset: 0 }}
                      transition={{
                        duration: 1.1,
                        repeat: Infinity,
                        ease: "linear",
                      }}
                    />
                  )}
                </g>
              );
            })}

            {/* Peer-to-Peer Agent Handoff Curves */}
            {current.handoffs.map((h, idx) => {
              const fromNode = AGENT_NODES.find((n) => n.id === h.from);
              const toNode = AGENT_NODES.find((n) => n.id === h.to);
              if (!fromNode || !toNode) return null;
              const d = curvedPath(fromNode.x, fromNode.y, toNode.x, toNode.y);
              return (
                <g key={`${h.from}-${h.to}-${idx}`}>
                  <path
                    d={d}
                    fill="none"
                    stroke="#FF7A45"
                    strokeWidth="0.55"
                    strokeOpacity={0.35}
                  />
                  <motion.path
                    d={d}
                    fill="none"
                    stroke="#FF7A45"
                    strokeWidth="0.7"
                    strokeDasharray="2 4"
                    initial={{ strokeDashoffset: 12 }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{
                      duration: 0.9,
                      repeat: Infinity,
                      ease: "linear",
                    }}
                  />
                </g>
              );
            })}
          </svg>

          {/* Central DEVPILOT CORE Hub */}
          <motion.div
            animate={{
              scale: current.stage === 2 ? [1, 1.03, 1] : 1,
            }}
            transition={{ duration: 1.4, repeat: current.stage === 2 ? Infinity : 0 }}
            style={{ left: "50%", top: "50%" }}
            className="surface-card absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-2xl border-accent/45 px-5 py-3.5 text-center shadow-[0_0_40px_-10px_rgba(0,229,195,0.28)]"
          >
            <div className="mx-auto mb-1.5 flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <Cpu className="h-4 w-4" />
            </div>
            <p className="font-mono text-[11px] font-semibold tracking-wider text-foreground">
              DEVPILOT CORE
            </p>
            <p className="mt-0.5 text-[10px] font-medium text-accent">
              {current.coreStatus}
            </p>
          </motion.div>

          {/* Clickable Specialist Nodes */}
          {AGENT_NODES.map((node) => {
            const Icon = node.icon;
            const state: NodeState = current.nodeStates[node.id] ?? "idle";
            const st = STATE_STYLES[state];
            const isInspected = inspectedNodeId === node.id;
            return (
              <motion.button
                key={node.id}
                type="button"
                onClick={() =>
                  setInspectedNodeId(isInspected ? null : node.id)
                }
                whileHover={{ scale: 1.05 }}
                animate={{
                  scale:
                    state === "active" || state === "handoff" ? 1.04 : 1,
                }}
                transition={{ duration: 0.2 }}
                style={{ left: `${node.x}%`, top: `${node.y}%` }}
                className={`absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-xl border px-2.5 py-1.5 transition-colors duration-300 cursor-pointer ${
                  st.border
                } ${st.bg} ${isInspected ? "ring-2 ring-accent/60" : ""}`}
              >
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  {state === "completed" ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                  ) : (
                    <Icon className={`h-3.5 w-3.5 ${st.text}`} />
                  )}
                  <span className="text-[11px] font-medium text-foreground">
                    {node.label}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Core Thought Stream + Node Inspector */}
        <div className="flex flex-col justify-between border-t border-border-subtle bg-secondary-bg/80 p-4 lg:col-span-4 lg:border-l lg:border-t-0">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                Core Thought Stream
              </span>
              <Badge
                variant={
                  current.stage === 7
                    ? "success"
                    : current.stage === 2
                    ? "ai"
                    : current.handoffs.length > 0
                    ? "handoff"
                    : "accent"
                }
                dot
              >
                {current.title}
              </Badge>
            </div>

            <div className="rounded-xl border border-accent/25 bg-accent/8 p-3 text-xs leading-relaxed text-foreground">
              {current.coreThought}
            </div>

            <AnimatePresence mode="wait">
              {inspectedNode && (
                <motion.div
                  key={inspectedNode.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="rounded-xl border border-border-strong bg-elevated p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">
                      {inspectedNode.label}
                    </span>
                    <Badge variant="outline">
                      {STATE_STYLES[inspectedState].label}
                    </Badge>
                  </div>
                  <p className="text-secondary">{inspectedNode.role}</p>
                </motion.div>
              )}
            </AnimatePresence>

            {current.handoffs.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-handoff">
                  Agent-to-Agent Handoffs
                </p>
                {current.handoffs.map((h, i) => (
                  <motion.div
                    key={`${current.stage}-ho-${i}`}
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="rounded-xl border border-handoff/30 bg-handoff/10 p-2.5 text-xs"
                  >
                    <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-handoff">
                      <span>{h.from}</span>
                      <ArrowRight className="h-3 w-3" />
                      <span>{h.to}</span>
                    </div>
                    <p className="mt-0.5 text-foreground">{h.message}</p>
                  </motion.div>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                Stage Outputs
              </p>
              {current.updates.map((u, idx) => (
                <motion.div
                  key={`${current.stage}-up-${idx}`}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: idx * 0.06 }}
                  className="rounded-lg border border-border-subtle bg-panel px-3 py-2 text-xs text-secondary"
                >
                  {u}
                </motion.div>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-2 border-t border-border-subtle pt-3">
            <div className="flex items-center justify-between text-[10px] text-muted">
              <span className="uppercase tracking-wider">Click node or stage</span>
              <span>Simulated Demo</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {STAGES.map((s, idx) => (
                <button
                  key={s.stage}
                  type="button"
                  onClick={() => {
                    setStageIndex(idx);
                    setPaused(true);
                  }}
                  className={`rounded-md px-2 py-1 font-mono text-[11px] cursor-pointer transition-colors ${
                    stageIndex === idx
                      ? "bg-accent text-accent-fg font-semibold"
                      : "bg-elevated text-secondary hover:text-foreground"
                  }`}
                >
                  0{s.stage}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
