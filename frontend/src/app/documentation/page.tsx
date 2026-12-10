"use client";

import React, { useState } from "react";
import { BookOpen, Database, FileText, Server } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, Card, SectionHeader } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";

export default function DocumentationPage() {
  const { activeProject } = useDevPilot();
  const [docTab, setDocTab] = useState<"readme" | "api" | "schema">("readme");

  return (
    <AppShell>
      <SectionHeader
        title="Documentation"
        description={`Documentation Agent outputs: README, API contracts, and database schema reference for ${activeProject.name}.`}
        actions={<Badge variant="ai">Generated Preview (Mock)</Badge>}
      />

      <div className="mb-5 flex flex-wrap gap-2">
        {[
          { id: "readme", label: "README & Setup", icon: FileText },
          { id: "api", label: "API Reference", icon: Server },
          { id: "schema", label: "Database Schema", icon: Database },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setDocTab(t.id as typeof docTab)}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                docTab === t.id
                  ? "bg-accent text-white"
                  : "border border-border-subtle bg-panel text-secondary hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      <Card className="space-y-4">
        {docTab === "readme" && (
          <div className="space-y-3 text-xs leading-relaxed">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-semibold">{activeProject.name} — Setup Guide</h2>
            </div>
            <p className="text-secondary">{activeProject.description}</p>
            <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-background p-3.5 font-mono text-xs text-foreground">
{`# 1. Install dependencies
pnpm install

# 2. Configure environment variables (see .env.example)
cp .env.example .env.local

# 3. Start local development server
pnpm run dev`}
            </pre>
          </div>
        )}

        {docTab === "api" && (
          <div className="space-y-3 text-xs">
            <h2 className="text-sm font-semibold">REST API Endpoints</h2>
            <div className="space-y-2">
              {[
                { method: "POST", path: "/api/webhooks/stripe", desc: "Verifies Stripe raw-body HMAC signature and updates order status." },
                { method: "GET", path: "/api/orders", desc: "Lists authenticated user order history (indexed by user_id, created_at)." },
                { method: "GET", path: "/health", desc: "Service health probe." },
              ].map((ep) => (
                <div
                  key={ep.path}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-border-subtle bg-secondary-bg p-3 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="accent" className="font-mono">{ep.method}</Badge>
                    <span className="font-mono font-medium text-foreground">{ep.path}</span>
                  </div>
                  <span className="text-secondary">{ep.desc}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {docTab === "schema" && (
          <div className="space-y-3 text-xs">
            <h2 className="text-sm font-semibold">
              Database Schema ({activeProject.databaseProvider})
            </h2>
            <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-background p-3.5 font-mono text-xs text-foreground">
{`TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  status text NOT NULL DEFAULT 'pending',
  total_cents integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Proposed by Database Agent (Approval APR-302)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_orders_user_created
ON public.orders (user_id, created_at DESC);`}
            </pre>
          </div>
        )}
      </Card>
    </AppShell>
  );
}
