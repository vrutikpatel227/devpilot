"use client";

import React, { useState } from "react";
import { Bug, FlaskConical, Play } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import {
  Badge,
  Button,
  Card,
  SectionHeader,
  SeverityBadge,
} from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { formatRelativeTime } from "@/lib/utils";

export default function TestingPage() {
  const { testSuites, runTestSuite, errors } = useDevPilot();
  const [lang, setLang] = useState<"en" | "hinglish">("en");

  return (
    <AppShell>
      <SectionHeader
        title="Testing & Debugging"
        description="Simulated test runner results, build checks, and Error Explainer Agent diagnostics (English & Hinglish)."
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

      {/* Test Suites */}
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {testSuites.map((suite) => (
          <Card key={suite.id} className="flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Badge variant="outline">{suite.framework}</Badge>
                <Badge
                  variant={
                    suite.status === "Passed"
                      ? "success"
                      : suite.status === "Running"
                      ? "accent"
                      : "error"
                  }
                >
                  {suite.status}
                </Badge>
              </div>
              <h2 className="text-sm font-semibold">{suite.name}</h2>
              <p className="text-xs text-secondary">
                {suite.passed}/{suite.total} passed • {suite.failed} failed •{" "}
                {suite.duration}
              </p>
            </div>
            <div className="flex items-center justify-between border-t border-border-subtle pt-3 text-xs">
              <span className="text-muted">
                {formatRelativeTime(suite.lastRun)}
              </span>
              <Button
                size="sm"
                variant="secondary"
                loading={suite.status === "Running"}
                onClick={() => runTestSuite(suite.id)}
              >
                <Play className="h-3 w-3" />
                Re-test (Mock)
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {/* Error Reports + Explainer */}
      <div className="space-y-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Bug className="h-4 w-4 text-error" />
          Error Reports & Error Explainer Agent
        </h2>
        {errors.map((err) => (
          <Card key={err.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SeverityBadge severity={err.severity} />
                <span className="font-mono text-xs text-muted">
                  {err.filePath}:{err.line}
                </span>
              </div>
              <Badge variant="outline">{err.status}</Badge>
            </div>

            <h3 className="text-sm font-semibold text-foreground">{err.title}</h3>
            <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-background p-3 font-mono text-xs text-error">
              {err.message}
            </pre>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-lg border border-border-subtle bg-elevated p-3 text-xs">
                <p className="font-semibold text-accent">
                  Why it happened ({lang === "en" ? "English" : "Hinglish"})
                </p>
                <p className="mt-1 leading-relaxed text-foreground">
                  {lang === "en" ? err.explanationEn : err.explanationHinglish}
                </p>
              </div>
              <div className="rounded-lg border border-border-subtle bg-elevated p-3 text-xs space-y-2">
                <div>
                  <p className="font-semibold text-warning">Consequences</p>
                  <p className="mt-0.5 text-secondary">{err.consequences}</p>
                </div>
                <div>
                  <p className="font-semibold text-success">Suggested Fix</p>
                  <p className="mt-0.5 text-foreground">{err.suggestedFix}</p>
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
