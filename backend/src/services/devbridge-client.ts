import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { env } from "../config/env";

export interface DevBridgeStatus {
  connected: boolean;
  configured: boolean;
  source: "dashboard" | "env" | "none";
  url: string;
  availableTools: string[];
  error?: string;
}

function maskBridgeUrl(rawUrl: string): string {
  if (!rawUrl) return "not-configured";
  try {
    const u = new URL(rawUrl);
    const parts = u.pathname.split("/").filter(Boolean);
    if (parts.length > 0) {
      const last = parts[parts.length - 1];
      if (last.length > 10) {
        parts[parts.length - 1] = `${last.slice(0, 6)}...${last.slice(-4)}`;
      }
    }
    return `${u.origin}/${parts.join("/")}`;
  } catch {
    return "configured";
  }
}

/**
 * Integrates with the user's existing DevBridge MCP server without replacing
 * or duplicating its local execution capabilities.
 * Supports direct Dashboard configuration (.env optional) with .env fallback.
 */
export class DevBridgeClient {
  private client: Client | null = null;
  private availableTools: string[] = [];
  private lastError: string | undefined;
  private runtimeUrl: string | undefined;
  private runtimeToken: string | undefined;

  private resolveConfig(): {
    url: string | undefined;
    token: string | undefined;
    source: "dashboard" | "env" | "none";
  } {
    if (this.runtimeUrl && this.runtimeUrl.trim().length > 0) {
      return {
        url: this.runtimeUrl.trim(),
        token: this.runtimeToken?.trim() || undefined,
        source: "dashboard",
      };
    }
    if (env.DEVBRIDGE_MCP_URL && env.DEVBRIDGE_MCP_URL.trim().length > 0) {
      return {
        url: env.DEVBRIDGE_MCP_URL.trim(),
        token: env.DEVBRIDGE_MCP_TOKEN?.trim() || undefined,
        source: "env",
      };
    }
    return { url: undefined, token: undefined, source: "none" };
  }

  async setRuntimeConfig(url: string, token?: string): Promise<DevBridgeStatus> {
    if (this.client) {
      try {
        await this.client.close();
      } catch {
        // Ignore close errors from stale transport
      }
      this.client = null;
      this.availableTools = [];
    }
    this.runtimeUrl = url.trim();
    this.runtimeToken = token?.trim() || undefined;
    this.lastError = undefined;
    return this.connect();
  }

  async clearRuntimeConfig(): Promise<DevBridgeStatus> {
    if (this.client) {
      try {
        await this.client.close();
      } catch {
        // Ignore close errors
      }
      this.client = null;
      this.availableTools = [];
    }
    this.runtimeUrl = undefined;
    this.runtimeToken = undefined;
    this.lastError = undefined;

    if (env.DEVBRIDGE_MCP_URL) {
      return this.connect();
    }
    return this.getStatus();
  }

  async connect(): Promise<DevBridgeStatus> {
    const cfg = this.resolveConfig();
    if (!cfg.url) {
      this.lastError =
        "DevBridge MCP URL is not configured. Add it in Connect AI (/connect) or .env.";
      return this.getStatus();
    }

    try {
      const headers: Record<string, string> = {};
      if (cfg.token) {
        headers.Authorization = `Bearer ${cfg.token}`;
      }

      const transport = new StreamableHTTPClientTransport(new URL(cfg.url), {
        requestInit: { headers },
      });

      const client = new Client({
        name: "devpilot-orchestrator-client",
        version: "0.1.0",
      });

      await client.connect(transport);
      const toolsResp = await client.listTools();
      this.client = client;
      this.availableTools = toolsResp.tools.map((t) => t.name);
      this.lastError = undefined;
      return this.getStatus();
    } catch (err) {
      this.client = null;
      this.availableTools = [];
      this.lastError =
        err instanceof Error
          ? `DevBridge unavailable: ${err.message}`
          : "DevBridge connection failed.";
      return this.getStatus();
    }
  }

  getStatus(): DevBridgeStatus {
    const cfg = this.resolveConfig();
    return {
      connected: this.client !== null,
      configured: cfg.source !== "none",
      source: cfg.source,
      url: cfg.url ? maskBridgeUrl(cfg.url) : "not-configured",
      availableTools: this.availableTools,
      error: this.lastError,
    };
  }

  async callTool(
    toolName: string,
    args: Record<string, unknown>
  ): Promise<{ ok: boolean; result?: unknown; error?: string }> {
    if (!this.client) {
      const status = await this.connect();
      if (!status.connected || !this.client) {
        return {
          ok: false,
          error:
            status.error ??
            "DevBridge MCP is offline. Local operation was not executed.",
        };
      }
    }

    if (
      this.availableTools.length > 0 &&
      !this.availableTools.includes(toolName)
    ) {
      return {
        ok: false,
        error: `DevBridge tool "${toolName}" is not exposed by the connected DevBridge server.`,
      };
    }

    try {
      const res = await this.client.callTool({
        name: toolName,
        arguments: args,
      });
      return { ok: true, result: res };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? `DevBridge tool "${toolName}" failed: ${err.message}`
            : "DevBridge tool execution failed.",
      };
    }
  }
}
