"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Bug, CheckCircle2 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import {
  Badge,
  Button,
  Card,
  SectionHeader,
  SeverityBadge,
} from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";

export default function DebuggingPage() {
  const { errors, activeProject } = useDevPilot();
  const [lang, setLang] = useState<"en" | "hinglish">("en");

  return (
    <AppShell>
      <SectionHeader
        title="Debugging"
        description={`Root cause diagnostics and Error Explainer Agent explanations for ${activeProject.name}.`}
        actions={
          <div className="flex items-center gap-1 rounded-lg border border-border-subtle bg-panel p-1">
            <button
              onClick={() => setLang("en")}
              className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                lang === "en" ? "bg-accent text-white" : "text-secondary"
              }`}
            >
              English
            </button>
            <button
              onClick={() => setLang("hinglish")}
              className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                lang === "hinglish" ? "bg-accent text-white" : "text-secondary"
              }`}
            >
              Hinglish
            </button>
          </div>
        }
      />

      <div className="space-y-4">
        {errors.map((err) => (
          <Card key={err.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bug className="h-4 w-4 text-error" />
                <SeverityBadge severity={err.severity} />
                <span className="font-mono text-xs text-muted">
                  {err.filePath}:{err.line}
                </span>
              </div>
              <Badge variant="outline">{err.status}</Badge>
            </div>

            <h2 className="text-sm font-semibold text-foreground">{err.title}</h2>
            <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-background p-3 font-mono text-xs text-error">
              {err.message}
            </pre>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-lg border border-border-subtle bg-secondary-bg p-3 text-xs">
                <p className="font-semibold text-ai">
                  Root Cause ({lang === "en" ? "English" : "Hinglish"})
                </p>
                <p className="mt-1 leading-relaxed text-foreground">
                  {lang === "en" ? err.explanationEn : err.explanationHinglish}
                </p>
              </div>
              <div className="rounded-lg border border-border-subtle bg-secondary-bg p-3 text-xs space-y-2">
                <div>
                  <p className="font-semibold text-warning">Possible Consequences</p>
                  <p className="mt-0.5 text-secondary">{err.consequences}</p>
                </div>
                <div>
                  <p className="font-semibold text-success">Suggested Fix</p>
                  <p className="mt-0.5 text-foreground">{err.suggestedFix}</p>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Link href="/approvals">
                <Button variant="secondary" size="sm">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Review Proposed Patch in Approvals
                </Button>
              </Link>
            </div>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
