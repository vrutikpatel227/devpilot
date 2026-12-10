import { AuditLogRecord } from "../types/domain";
import { maskSecrets } from "../security/secret-masker";
import { DataStore } from "../db/store";

export class RunLogService {
  constructor(private readonly store: DataStore) {}

  async record(entry: Omit<AuditLogRecord, "id" | "timestamp" | "secretsMasked">) {
    const sanitized: AuditLogRecord = {
      ...entry,
      id: `AUD-${Date.now().toString(36).toUpperCase()}`,
      inputSummary: maskSecrets(entry.inputSummary),
      resultSummary: maskSecrets(entry.resultSummary),
      actionSummary: maskSecrets(entry.actionSummary),
      secretsMasked: true,
      timestamp: new Date().toISOString(),
    };
    await this.store.addAuditLog(sanitized);
    return sanitized;
  }

  async list(projectId?: string) {
    return this.store.listAuditLogs(projectId);
  }
}
