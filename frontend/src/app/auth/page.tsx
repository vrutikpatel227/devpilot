"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, Cpu, LogOut, Trash2 } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";

export default function AuthPage() {
  const router = useRouter();
  const {
    mockUser,
    loginUser,
    registerUser,
    logoutUser,
    deleteAccount,
    pushToast,
    backendHealth,
  } = useDevPilot();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      if (mode === "register") {
        await registerUser(name.trim(), email.trim(), password);
      } else {
        await loginUser(email.trim(), password);
      }
      router.push("/dashboard");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to reach DevPilot backend. Please try again.";
      setErrorMsg(message);
      pushToast({
        title: mode === "register" ? "Sign up failed" : "Sign in failed",
        description: message,
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteAccount() {
    setLoading(true);
    setErrorMsg(null);
    try {
      await deleteAccount();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to delete account.";
      setErrorMsg(message);
      pushToast({
        title: "Failed to delete account",
        description: message,
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10 hero-spotlight">
      <div className="w-full max-w-md space-y-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-secondary hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to DevPilot Home
        </Link>

        <Card className="space-y-5 p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-fg">
                <Cpu className="h-4 w-4" />
              </div>
              <div>
                <h1 className="text-base font-semibold">DevPilot Account</h1>
                <p className="text-xs text-secondary">
                  {backendHealth?.database.connected
                    ? "Connected to Neon PostgreSQL"
                    : "Backend Auth"}
                </p>
              </div>
            </div>
            <Badge variant={backendHealth?.ok ? "success" : "warning"} dot>
              {backendHealth?.ok ? "Live" : "Checking..."}
            </Badge>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-error/40 bg-error/10 p-3 text-xs text-error"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {mockUser.signedIn ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-border-subtle bg-secondary-bg p-4 text-xs space-y-1">
                <p className="text-muted">Signed in as</p>
                <p className="text-sm font-semibold text-foreground">{mockUser.name}</p>
                <p className="font-mono text-secondary">{mockUser.email}</p>
              </div>

              <div className="flex flex-col gap-2">
                <Link href="/dashboard">
                  <Button className="w-full">Go to Dashboard</Button>
                </Link>
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  onClick={logoutUser}
                >
                  <LogOut className="h-4 w-4" />
                  Logout
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  className="w-full"
                  loading={loading}
                  onClick={handleDeleteAccount}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete Account &amp; All Data
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-border-subtle bg-elevated p-1">
                {(
                  [
                    { id: "login", label: "Login" },
                    { id: "register", label: "Sign Up" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setMode(tab.id);
                      setErrorMsg(null);
                    }}
                    className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      mode === tab.id
                        ? "bg-panel text-foreground shadow-sm"
                        : "text-secondary hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "register" && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-secondary">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Enter your full name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-medium text-secondary">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="Enter your email address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-secondary">
                    Password (min 6 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>

                <Button type="submit" className="w-full" loading={loading}>
                  {mode === "login" ? "Sign In" : "Create Account"}
                </Button>
              </form>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
