export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4100";

const TOKEN_KEY = "devpilot_auth_token";

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(TOKEN_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_KEY);
  }
}

export interface BackendHealth {
  ok: boolean;
  service: string;
  database: {
    mode: "postgresql" | "local-memory";
    connected: boolean;
    provider: string;
    detail: string;
  };
  devBridge: {
    connected: boolean;
    url: string;
    availableTools: string[];
    error?: string;
  };
  llm: {
    provider: string;
    model: string;
    configured: boolean;
    source?: string;
  };
  githubConfigured: boolean;
  workspaceRoot: string;
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((init?.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const errMsg =
      typeof (body as { error?: unknown }).error === "string"
        ? (body as { error: string }).error
        : `API request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return res.json() as Promise<T>;
}

export async function fetchBackendHealth(): Promise<BackendHealth | null> {
  try {
    return await apiFetch<BackendHealth>("/api/health");
  } catch {
    return null;
  }
}
