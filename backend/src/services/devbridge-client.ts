import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { env } from "../config/env";

export interface DevBridgeStatus {
  connected: boolean;
  url: string;
  availableTools: string[];
  error?: string;
}

/**
 * Integrates with the user's existing DevBridge MCP server without replacing
 * or duplicating its local execution capabilities.
 */
export class DevBridgeClient {
  private client: Client | null = null;
  private availableTools: string[] = [];
  private lastError: string | undefined;

  async connect(): Promise<DevBridgeStatus> {
    if (!env.DEVBRIDGE_MCP_URL) {
      this.lastError = "DEVBRIDGE_MCP_URL is not configured.";
      return this.getStatus();
    }

    try {
      const headers: Record<string, string> = {};
      if (env.DEVBRIDGE_MCP_TOKEN) {
        headers.Authorization = `Bearer ${env.DEVBRIDGE_MCP_TOKEN}`;
      }

      const transport = new StreamableHTTPClientTransport(
        new URL(env.DEVBRIDGE_MCP_URL),
        { requestInit: { headers } }
      );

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
    return {
      connected: this.client !== null,
      url: env.DEVBRIDGE_MCP_URL || "not-configured",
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
