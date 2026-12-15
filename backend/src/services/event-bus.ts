import { Response } from "express";

export interface LiveAgentActivity {
  seq?: number;
  agentId: string;
  agentName: string;
  role: string;
  status: "Idle" | "Working" | "Waiting Approval" | "Completed" | "Failed";
  currentTask: string;
  projectId?: string;
  startedAt: string;
  updatedAt: string;
  outputSummary?: string;
}

export interface LiveEvent {
  type:
    | "agent_update"
    | "project_update"
    | "task_update"
    | "approval_update"
    | "terminal_output"
    | "test_update"
    | "debug_update"
    | "deployment_update"
    | "audit_log"
    | "devbridge_updated";
  payload: unknown;
  timestamp: string;
}

class LiveEventBus {
  private clients = new Set<Response>();
  private agentStates = new Map<string, LiveAgentActivity>();
  private recentEvents: LiveEvent[] = [];
  private seqCounter = 0;

  addClient(res: Response) {
    this.clients.add(res);
    res.on("close", () => {
      this.clients.delete(res);
    });
  }

  emit(type: LiveEvent["type"], payload: unknown) {
    const evt: LiveEvent = {
      type,
      payload,
      timestamp: new Date().toISOString(),
    };
    this.recentEvents.unshift(evt);
    if (this.recentEvents.length > 50) {
      this.recentEvents.length = 50;
    }

    const line = `data: ${JSON.stringify(evt)}\n\n`;
    for (const client of this.clients) {
      try {
        client.write(line);
      } catch {
        this.clients.delete(client);
      }
    }
  }

  setAgentActivity(activity: Omit<LiveAgentActivity, "updatedAt" | "seq">) {
    const existing = this.agentStates.get(activity.agentId);
    const seq = existing?.seq ?? ++this.seqCounter;
    const full: LiveAgentActivity = {
      ...activity,
      seq,
      updatedAt: new Date().toISOString(),
    };
    this.agentStates.set(activity.agentId, full);
    this.emit("agent_update", full);
    return full;
  }

  getLiveSnapshot() {
    return {
      agents: Array.from(this.agentStates.values()),
      recentEvents: this.recentEvents.slice(0, 25),
    };
  }
}

export const liveBus = new LiveEventBus();
