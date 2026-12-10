"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { AlertCircle, Inbox, Loader2 } from "lucide-react";
import { SeverityLevel, TaskStatus } from "@/types/devpilot";

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "surface-card rounded-2xl p-4 sm:p-5 transition-all duration-150",
        className
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  variant = "default",
  dot = false,
  className,
  children,
}: {
  variant?:
    | "default"
    | "accent"
    | "ai"
    | "handoff"
    | "success"
    | "warning"
    | "error"
    | "outline";
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const styles = {
    default: "bg-elevated text-secondary border-border-subtle",
    accent: "bg-accent/10 text-accent border-accent/25",
    ai: "bg-ai/10 text-ai border-ai/25",
    handoff: "bg-handoff/10 text-handoff border-handoff/25",
    success: "bg-success/10 text-success border-success/25",
    warning: "bg-warning/10 text-warning border-warning/25",
    error: "bg-error/10 text-error border-error/25",
    outline: "bg-transparent text-secondary border-border-subtle",
  }[variant];

  const dotColor = {
    default: "bg-secondary",
    accent: "bg-accent",
    ai: "bg-ai",
    handoff: "bg-handoff",
    success: "bg-success",
    warning: "bg-warning",
    error: "bg-error",
    outline: "bg-secondary",
  }[variant];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-tight",
        styles,
        className
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", dotColor)} />}
      {children}
    </span>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  className,
  children,
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "success";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}) {
  const variants = {
    primary:
      "bg-accent text-accent-fg font-semibold hover:bg-accent-hover border-transparent shadow-[0_1px_12px_-2px_rgba(0,229,195,0.35)]",
    secondary:
      "bg-elevated text-foreground hover:bg-white/[0.08] border-border-subtle hover:border-border-strong shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]",
    ghost:
      "bg-transparent text-secondary hover:text-foreground hover:bg-elevated border-transparent",
    danger: "bg-error/10 text-error hover:bg-error/20 border-error/25",
    success: "bg-success/10 text-success hover:bg-success/20 border-success/25",
  }[variant];

  const sizes = {
    sm: "h-8 px-3 text-xs rounded-lg",
    md: "h-9 px-4 text-xs sm:text-sm rounded-lg",
    lg: "h-11 px-6 text-sm rounded-xl",
  }[size];

  return (
    <button
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 border font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
        variants,
        sizes,
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  );
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const map: Record<
    TaskStatus,
    "default" | "accent" | "ai" | "success" | "warning" | "error"
  > = {
    Pending: "default",
    Planning: "ai",
    "Waiting for Approval": "warning",
    "In Progress": "accent",
    Completed: "success",
    Failed: "error",
    Cancelled: "default",
    Blocked: "warning",
  };
  return (
    <Badge variant={map[status]} dot>
      {status}
    </Badge>
  );
}

export function SeverityBadge({ severity }: { severity: SeverityLevel }) {
  const map: Record<
    SeverityLevel,
    "default" | "accent" | "warning" | "error"
  > = {
    Critical: "error",
    High: "error",
    Medium: "warning",
    Low: "accent",
    Informational: "default",
  };
  return <Badge variant={map[severity]}>{severity}</Badge>;
}

export function ListStateWrapper({
  state,
  emptyTitle = "No items found",
  emptyDescription = "Adjust your filters or create a new item.",
  errorMessage = "Failed to load simulated data.",
  onRetry,
  children,
}: {
  state: "populated" | "loading" | "empty" | "error";
  emptyTitle?: string;
  emptyDescription?: string;
  errorMessage?: string;
  onRetry?: () => void;
  children: React.ReactNode;
}) {
  if (state === "loading") {
    return (
      <div className="space-y-3 py-6" aria-busy="true">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-16 animate-pulse rounded-2xl border border-border-subtle bg-panel/60"
          />
        ))}
      </div>
    );
  }
  if (state === "error") {
    return (
      <Card className="flex flex-col items-center justify-center py-10 text-center">
        <AlertCircle className="mb-2 h-7 w-7 text-error" />
        <p className="text-sm font-medium text-foreground">{errorMessage}</p>
        {onRetry && (
          <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
            Retry
          </Button>
        )}
      </Card>
    );
  }
  if (state === "empty") {
    return (
      <Card className="flex flex-col items-center justify-center py-10 text-center">
        <Inbox className="mb-2 h-7 w-7 text-muted" />
        <p className="text-sm font-medium text-foreground">{emptyTitle}</p>
        <p className="mt-1 text-xs text-secondary">{emptyDescription}</p>
      </Card>
    );
  }
  return <>{children}</>;
}

export function SectionHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 border-b border-border-subtle pb-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-semibold tracking-[-0.025em] text-foreground sm:text-2xl">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-xs text-secondary sm:text-sm">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
