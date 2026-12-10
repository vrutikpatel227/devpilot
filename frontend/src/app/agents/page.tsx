"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Bot, Search } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import {
  Badge,
  Card,
  ListStateWrapper,
  SectionHeader,
} from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { AgentCategory } from "@/types/devpilot";

const CATEGORIES: ("All" | AgentCategory)[] = [
  "All",
  "Core",
  "Planning & Design",
  "Engineering",
  "Quality & Security",
  "Operations",
];

export default function AgentsPage() {
  const { agents, toggleAgent } = useDevPilot();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"All" | AgentCategory>("All");

  const filtered = agents.filter((a) => {
    const matchesCat = category === "All" || a.category === category;
    const matchesQuery =
      a.name.toLowerCase().includes(search.toLowerCase()) ||
      a.description.toLowerCase().includes(search.toLowerCase());
    return matchesCat && matchesQuery;
  });

  return (
    <AppShell>
      <SectionHeader
        title="Agent Management"
        description="All 23 modular specialist agents coordinated by the DevPilot Orchestrator."
        actions={
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter agents..."
              className="h-8 rounded-lg border border-border-subtle bg-elevated pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        }
      />

      <div className="mb-5 flex flex-wrap gap-1.5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              category === cat
                ? "bg-accent text-white"
                : "border border-border-subtle bg-panel text-secondary hover:text-foreground"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <ListStateWrapper
        state={filtered.length === 0 ? "empty" : "populated"}
        emptyTitle="No matching agents"
        emptyDescription="Try clearing your search or selecting All categories."
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((agent) => (
            <motion.div
              key={agent.id}
              layout
              transition={{ duration: 0.3 }}
            >
              <Card className="flex h-full flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/15 text-accent">
                        <Bot className="h-4 w-4" />
                      </div>
                      <div>
                        <h2 className="text-sm font-semibold">{agent.name}</h2>
                        <p className="text-[11px] text-muted">{agent.role}</p>
                      </div>
                    </div>
                    <Badge
                      variant={
                        agent.status === "Active"
                          ? "accent"
                          : agent.status === "Waiting Approval"
                          ? "warning"
                          : agent.status === "Disabled"
                          ? "error"
                          : "default"
                      }
                    >
                      {agent.status}
                    </Badge>
                  </div>

                  <p className="text-xs leading-relaxed text-secondary">
                    {agent.description}
                  </p>

                  {agent.currentTask && (
                    <div className="rounded-lg border border-border-subtle bg-elevated px-2.5 py-2 text-[11px] text-foreground">
                      <span className="text-muted">Current: </span>
                      {agent.currentTask}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1">
                    {agent.capabilities.map((cap) => (
                      <Badge key={cap} variant="outline" className="text-[10px]">
                        {cap}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-border-subtle pt-3 text-xs">
                  <span className="text-muted">
                    {agent.tasksCompleted} runs • avg {agent.avgDuration}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleAgent(agent.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      agent.enabled
                        ? "bg-success/15 text-success hover:bg-success/25"
                        : "bg-elevated text-secondary hover:text-foreground"
                    }`}
                  >
                    {agent.enabled ? "Enabled" : "Disabled"}
                  </button>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      </ListStateWrapper>
    </AppShell>
  );
}
