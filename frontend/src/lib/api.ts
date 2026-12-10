export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4100";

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
  };
  githubConfigured: boolean;
  workspaceRoot: string;
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      (body as { error?: string }).error || `API request failed (${res.status})`
    );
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
