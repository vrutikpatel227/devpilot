"use client";

import React, { useState } from "react";
import { Bug, Send } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import {
  Badge,
  Button,
  Card,
  SectionHeader,
  SeverityBadge,
} from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";
import { apiFetch } from "@/lib/api";

export default function DebuggingPage() {
  const { errors, activeProject, pushToast } = useDevPilot();
  const [lang, setLang] = useState<"en" | "hinglish">("en");
  const [errorInput, setErrorInput] = useState("");
  const [running, setRunning] = useState(false);

  async function handleExplain(e: React.FormEvent) {
    e.preventDefault();
    if (!errorInput.trim()) return;
    setRunning(true);
    try {
      await apiFetch("/api/debugging/explain", {
        method: "POST",
        body: JSON.stringify({
          projectId: activeProject.id,
          errorMessage: errorInput.trim(),
          language: lang,
        }),
      });
      setErrorInput("");
      pushToast({ title: "Debugger Agent analyzed error", variant: "success" });
    } catch (err) {
      pushToast({
        title: "Debug request failed",
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    } finally {
      setRunning(false);
    }
  }

  return (
    <AppShell>
      <SectionHeader
        title="Debugging"
        description={`Live Debugger & Error Explainer Agent diagnostics for ${activeProject.name}.`}
        actions={
          <div className="flex items-center gap-1 rounded-lg border border-border-subtle bg-panel p-1">
            <button
              onClick={() => setLang("en")}
              className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                lang === "en" ? "bg-accent text-accent-fg font-semibold" : "text-secondary"
              }`}
            >
              English
            </button>
            <button
              onClick={() => setLang("hinglish")}
              className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                lang === "hinglish" ? "bg-accent text-accent-fg font-semibold" : "text-secondary"
              }`}
            >
              Hinglish
            </button>
          </div>
        }
      />

      <Card className="mb-6">
        <form onSubmit={handleExplain} className="flex flex-col gap-2 sm:flex-row">
          <input
            value={errorInput}
            onChange={(e) => setErrorInput(e.target.value)}
            placeholder="Paste stack trace or error message to diagnose..."
            className="flex-1 rounded-lg border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs"
          />
          <Button type="submit" size="sm" loading={running}>
            <Send className="h-3.5 w-3.5" />
            Diagnose Error
          </Button>
        </form>
      </Card>

      {errors.length === 0 ? (
        <Card className="py-10 text-center text-xs text-secondary">
          No diagnostic reports yet in this session. Paste an error above or ask ChatGPT to debug an error.
        </Card>
      ) : (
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
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
