"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  BookOpen,
  Bot,
  Bug,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Code2,
  Command,
  Cpu,
  FlaskConical,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareCode,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  PlugZap,
  Radio,
  Rocket,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Terminal,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useDevPilot } from "@/context/devpilot-context";
import { Badge, Button } from "@/components/ui/primitives";
import { DevPilotLogo } from "@/components/ui/devpilot-logo";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { href: "/live", label: "Live Agents", icon: Radio },
      { href: "/workspace", label: "AI Workspace", icon: MessageSquareCode },
      { href: "/projects", label: "Projects", icon: FolderKanban },
      { href: "/tasks", label: "Tasks", icon: CheckSquare },
      { href: "/agents", label: "Agents", icon: Bot },
    ],
  },
  {
    label: "Development",
    items: [
      { href: "/code", label: "Code Workspace", icon: Code2 },
      { href: "/terminal", label: "Terminal", icon: Terminal },
      { href: "/debugging", label: "Debugging", icon: Bug },
      { href: "/testing", label: "Testing", icon: FlaskConical },
      { href: "/github", label: "GitHub", icon: GitBranch },
      { href: "/deployment", label: "Deployments", icon: Rocket },
    ],
  },
  {
    label: "Management",
    items: [
      { href: "/approvals", label: "Approvals", icon: ShieldCheck, showBadge: true },
      { href: "/activity", label: "Activity", icon: Activity },
      { href: "/connect", label: "Connect AI", icon: PlugZap },
      { href: "/documentation", label: "Documentation", icon: BookOpen },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    theme,
    toggleTheme,
    projects,
    activeProject,
    setActiveProjectId,
    approvals,
    toasts,
    dismissToast,
    mockUser,
    authLoading,
    logoutUser,
    backendHealth,
  } = useDevPilot();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");

  useEffect(() => {
    if (!authLoading && !mockUser.signedIn) {
      router.replace("/auth");
    }
  }, [authLoading, mockUser.signedIn, router]);

  const pendingApprovals = approvals.filter((a) => a.status === "Pending");
  const currentNav = ALL_NAV_ITEMS.find((i) => i.href === pathname);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
      if (e.key === "Escape") {
        setCmdOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredCmdItems = ALL_NAV_ITEMS.filter((i) =>
    i.label.toLowerCase().includes(cmdQuery.toLowerCase())
  );

  function renderNavGroups(collapsed: boolean, onNavigate?: () => void) {
    return NAV_GROUPS.map((group) => (
      <div key={group.label} className="space-y-0.5">
        {!collapsed && (
          <p className="px-3 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
            {group.label}
          </p>
        )}
        {group.items.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              onClick={onNavigate}
              className={cn(
                "group relative flex items-center rounded-lg py-1.5 text-[13px] font-medium transition-colors duration-150",
                collapsed ? "justify-center px-2" : "justify-between px-3",
                active
                  ? "bg-elevated text-foreground"
                  : "text-secondary hover:bg-elevated/60 hover:text-foreground"
              )}
            >
              {active && (
                <motion.span
                  layoutId="active-nav-pill"
                  transition={{ duration: 0.2 }}
                  className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-accent"
                />
              )}
              <span className="flex items-center gap-2.5">
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0 transition-colors",
                    active ? "text-accent" : "text-muted group-hover:text-secondary"
                  )}
                />
                {!collapsed && <span>{item.label}</span>}
              </span>
              {!collapsed && item.showBadge && pendingApprovals.length > 0 && (
                <span className="rounded-full bg-warning/15 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                  {pendingApprovals.length}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    ));
  }

  if (authLoading || !mockUser.signedIn) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background text-foreground">
        <div className="surface-card flex items-center gap-3 rounded-xl px-5 py-3 text-xs">
          <Cpu className="h-4 w-4 animate-pulse text-accent" />
          <span>
            {authLoading
              ? "Verifying DevPilot session..."
              : "Authentication required — redirecting to Sign In..."}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      {/* Desktop Left Sidebar (250px or 64px collapsed) */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-r border-border-subtle bg-panel transition-all duration-200 lg:flex",
          sidebarCollapsed ? "w-16" : "w-[250px]"
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-border-subtle px-3">
          <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
            <DevPilotLogo size={28} />
            {!sidebarCollapsed && (
              <div className="leading-none">
                <span className="text-sm font-semibold tracking-tight">DevPilot</span>
                <span className="block text-[10px] text-muted">AI Agent System</span>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded-md p-1 text-muted hover:bg-elevated hover:text-foreground cursor-pointer"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav
          className="flex-1 space-y-2 overflow-y-auto px-2 py-2"
          aria-label="Main navigation"
        >
          {renderNavGroups(sidebarCollapsed)}
        </nav>

        <div className="border-t border-border-subtle p-2.5">
          {mockUser.signedIn ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-elevated/70 p-2 text-xs">
              <Link href="/auth" className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/20 text-[11px] font-semibold text-accent">
                  {mockUser.name.charAt(0).toUpperCase()}
                </div>
                {!sidebarCollapsed && (
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{mockUser.name}</p>
                    <p className="truncate text-[10px] text-muted">{mockUser.email}</p>
                  </div>
                )}
              </Link>
              {!sidebarCollapsed && (
                <button
                  type="button"
                  onClick={() => {
                    logoutUser();
                    router.push("/auth");
                  }}
                  title="Logout"
                  aria-label="Logout"
                  className="rounded-md p-1.5 text-muted hover:bg-panel hover:text-error cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ) : (
            <Link
              href="/auth"
              className="flex items-center justify-center rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-fg hover:bg-accent-hover"
            >
              {sidebarCollapsed ? "In" : "Sign In / Sign Up"}
            </Link>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: -256 }}
              animate={{ x: 0 }}
              exit={{ x: -256 }}
              transition={{ duration: 0.2 }}
              className="relative z-10 flex w-[250px] flex-col border-r border-border-subtle bg-panel"
            >
              <div className="flex h-14 items-center justify-between border-b border-border-subtle px-4">
                <Link href="/" className="flex items-center gap-2">
                  <DevPilotLogo size={26} />
                  <span className="font-semibold">DevPilot</span>
                </Link>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation"
                  className="rounded-md p-1 text-secondary hover:text-foreground"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 space-y-2 overflow-y-auto px-2 py-2">
                {renderNavGroups(false, () => setMobileMenuOpen(false))}
              </nav>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border-subtle bg-panel/95 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg p-1.5 text-secondary hover:bg-elevated hover:text-foreground lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="hidden items-center gap-2 text-xs text-muted md:flex">
              <span>DevPilot</span>
              <span>/</span>
              <span className="font-medium text-foreground">
                {currentNav?.label ?? "Workspace"}
              </span>
            </div>

            <div className="hidden h-4 w-px bg-border-subtle md:block" />

            <div className="flex items-center gap-2">
              <label htmlFor="project-switcher" className="sr-only">
                Active Project
              </label>
              <select
                id="project-switcher"
                value={activeProject.id}
                onChange={(e) => setActiveProjectId(e.target.value)}
                className="max-w-[170px] truncate rounded-lg border border-border-subtle bg-elevated px-2.5 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-accent sm:max-w-[220px]"
              >
                {projects.length === 0 ? (
                  <option value="">No project yet</option>
                ) : (
                  projects.map((p) => {
                    const folderName = p.workspacePath
                      ? p.workspacePath.split(/[/\\]/).filter(Boolean).pop()
                      : "";
                    const label =
                      folderName && folderName.toLowerCase() !== p.name.toLowerCase()
                        ? `${p.name} (${folderName})`
                        : p.name;
                    return (
                      <option key={p.id} value={p.id}>
                        {label}
                      </option>
                    );
                  })
                )}
              </select>

              <Badge
                variant={backendHealth?.database.connected ? "success" : "warning"}
                dot
                className="hidden sm:inline-flex"
              >
                {backendHealth?.database.connected ? "Neon DB Live" : "Local Mode"}
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden items-center gap-2 rounded-lg border border-border-subtle bg-elevated px-2.5 py-1.5 text-xs text-secondary transition-colors hover:border-border-strong hover:text-foreground sm:inline-flex cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 text-muted" />
              <span>Quick Jump</span>
              <kbd className="rounded border border-border-subtle bg-panel px-1.5 py-0.5 font-mono text-[10px] text-muted">
                Ctrl K
              </kbd>
            </button>

            <Badge variant={backendHealth?.ok ? "success" : "warning"} className="hidden xl:inline-flex">
              {backendHealth?.ok ? "API Connected" : "API Offline"}
            </Badge>

            <Button
              variant="ghost"
              size="sm"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="hidden xl:inline-flex"
              onClick={() => setRightPanelOpen((v) => !v)}
              aria-label="Toggle contextual panel"
            >
              {rightPanelOpen ? (
                <PanelRightClose className="h-4 w-4" />
              ) : (
                <PanelRightOpen className="h-4 w-4" />
              )}
            </Button>
          </div>
        </header>

        <div className="flex min-w-0 flex-1 overflow-y-auto">
          <main className="min-w-0 flex-1 p-4 sm:p-6">
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="mx-auto max-w-7xl"
            >
              {children}
            </motion.div>
          </main>

          {/* Optional Contextual Panel (300px) */}
          {rightPanelOpen && (
            <aside className="hidden w-[300px] shrink-0 border-l border-border-subtle bg-panel p-4 xl:block">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Contextual Panel
              </h2>
              <div className="mt-3 space-y-3 text-xs">
                <div className="surface-card rounded-xl p-3">
                  <p className="font-semibold text-foreground">{activeProject.name}</p>
                  <p className="mt-1 font-mono text-[11px] text-secondary break-all">
                    {activeProject.workspacePath}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <Badge variant="accent">{activeProject.branch}</Badge>
                    <Badge variant="outline">{activeProject.databaseProvider}</Badge>
                  </div>
                </div>

                <div className="surface-card rounded-xl p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">SafeGuard Gate</span>
                    <Badge variant={pendingApprovals.length > 0 ? "warning" : "success"} dot>
                      {pendingApprovals.length} pending
                    </Badge>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-secondary">
                    Default mode is Read-Only. Writes and commands require explicit approval.
                  </p>
                  <Link
                    href="/approvals"
                    className="mt-2.5 inline-block font-medium text-accent hover:underline"
                  >
                    Review approvals →
                  </Link>
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Command Palette (Ctrl+K) */}
      <AnimatePresence>
        {cmdOpen && (
          <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-20 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.15 }}
              className="surface-card w-full max-w-lg overflow-hidden rounded-xl shadow-2xl"
            >
              <div className="flex items-center gap-2 border-b border-border-subtle px-3.5 py-2.5">
                <Command className="h-4 w-4 text-muted" />
                <input
                  autoFocus
                  value={cmdQuery}
                  onChange={(e) => setCmdQuery(e.target.value)}
                  placeholder="Jump to screen..."
                  className="flex-1 bg-transparent text-sm text-foreground focus:outline-none"
                />
                <button
                  onClick={() => setCmdOpen(false)}
                  className="rounded px-1.5 py-0.5 text-[11px] text-muted hover:text-foreground"
                >
                  ESC
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto p-2">
                {filteredCmdItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.href}
                      onClick={() => {
                        router.push(item.href);
                        setCmdOpen(false);
                        setCmdQuery("");
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium text-secondary hover:bg-elevated hover:text-foreground cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 text-accent" />
                        {item.label}
                      </span>
                      <span className="font-mono text-[10px] text-muted">{item.href}</span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Toast Notifications */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.25 }}
              className="surface-card flex w-80 items-start justify-between gap-3 rounded-xl p-3 shadow-xl"
            >
              <div>
                <p className="text-xs font-semibold text-foreground">{t.title}</p>
                {t.description && (
                  <p className="mt-0.5 text-xs text-secondary">{t.description}</p>
                )}
              </div>
              <button
                onClick={() => dismissToast(t.id)}
                className="text-muted hover:text-foreground"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
