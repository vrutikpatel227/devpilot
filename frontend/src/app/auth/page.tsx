"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Cpu, ShieldAlert } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { useDevPilot } from "@/context/devpilot-context";

export default function AuthPage() {
  const router = useRouter();
  const { signInMockUser, pushToast } = useDevPilot();
  const [mode, setMode] = useState<"login" | "register" | "recover">("login");
  const [email, setEmail] = useState("vrutik@devpilot.dev");
  const [name, setName] = useState("Vrutik Patel");
  const [password, setPassword] = useState("••••••••••••");
  const [loading, setLoading] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      if (mode === "recover") {
        pushToast({
          title: "Recovery email simulated",
          description: `Phase 1 mock mode: no real email sent to ${email}.`,
          variant: "info",
        });
        setMode("login");
        return;
      }
      signInMockUser(email, mode === "register" ? name : undefined);
      router.push("/dashboard");
    }, 450);
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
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
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white">
                <Cpu className="h-4 w-4" />
              </div>
              <div>
                <h1 className="text-base font-semibold">DevPilot Account</h1>
                <p className="text-xs text-secondary">Autonomous SDLC Platform</p>
              </div>
            </div>
            <Badge variant="warning">Mock Auth</Badge>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Phase 1 Frontend Preview: Authentication is simulated locally. Real session
              management & Supabase/Neon auth will be connected in Phase 2.
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-lg bg-elevated p-1">
            {(
              [
                { id: "login", label: "Login" },
                { id: "register", label: "Register" },
                { id: "recover", label: "Recover" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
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
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>

            {mode !== "recover" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-secondary">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>
            )}

            <Button type="submit" className="w-full" loading={loading}>
              {mode === "login" && "Sign In to Preview"}
              {mode === "register" && "Create Mock Account"}
              {mode === "recover" && "Send Simulated Reset Link"}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
