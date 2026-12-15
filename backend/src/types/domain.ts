export type TaskStatus =
  | "Pending"
  | "Planning"
  | "Waiting for Approval"
  | "In Progress"
  | "Completed"
  | "Failed"
  | "Cancelled"
  | "Blocked";

export type SeverityLevel =
  | "Critical"
  | "High"
  | "Medium"
  | "Low"
  | "Informational";

export type OperationCategory =
  | "read_file"
  | "write_file"
  | "run_command"
  | "install_dependencies"
  | "database_migration"
  | "git_branch"
  | "git_push"
  | "create_pr"
  | "deploy_production"
  | "destructive";

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: string;
}

export interface ProjectRecord {
  id: string;
  userId: string;
  name: string;
  description: string;
  workspacePath: string;
  repositoryUrl: string;
  branch: string;
  framework: string;
  databaseProvider: "Supabase PostgreSQL" | "Neon PostgreSQL" | "SQLite";
  status: "Healthy" | "Needs Attention" | "Building" | "Idle";
  healthScore: number;
  techStack: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SpecialistAgentRecord {
  id: string;
  name: string;
  role: string;
  category:
    | "Core"
    | "Planning & Design"
    | "Engineering"
    | "Quality & Security"
    | "Operations";
  description: string;
  capabilities: string[];
  enabled: boolean;
  status: "Active" | "Idle" | "Waiting Approval" | "Disabled";
  currentTask?: string;
  tasksCompleted: number;
}

export interface TaskRecord {
  id: string;
  projectId: string;
  userId: string;
  parentTaskId?: string;
  title: string;
  description: string;
  userRequest: string;
  assignedAgent: string;
  dependencies: string[];
  status: TaskStatus;
  approvalRequired: boolean;
  priority: "High" | "Medium" | "Low";
  startTime: string;
  completionTime?: string;
  output?: string;
  errorDetails?: string;
}

export interface ApprovalRecord {
  id: string;
  taskId: string;
  projectId: string;
  projectName: string;
  userId: string;
  actionType:
    | "File Write"
    | "Terminal Command"
    | "Dependency Install"
    | "Database Migration"
    | "Git Push"
    | "Pull Request"
    | "Production Deployment";
  title: string;
  whatWillHappen: string;
  affectedResources: string[];
  whyRequired: string;
  potentialConsequences: string;
  commandOrDiffPreview?: string;
  requestedByAgent: string;
  status: "Pending" | "Approved" | "Rejected";
  requestedAt: string;
  decidedAt?: string;
  consumed?: boolean;
  pendingPayload?: {
    toolName: string;
    category: OperationCategory;
    args: Record<string, unknown>;
    targetPath?: string;
    command?: string;
  };
}

export interface AuditLogRecord {
  id: string;
  userId: string;
  projectId: string;
  projectName: string;
  taskId?: string;
  agentName: string;
  toolName: string;
  actionSummary: string;
  inputSummary: string;
  resultSummary: string;
  approvedByUser: boolean | null;
  secretsMasked: boolean;
  timestamp: string;
  status: "Success" | "Blocked" | "Pending" | "Failed";
}

export interface ProjectMemoryRecord {
  id: string;
  userId: string;
  projectId: string;
  memoryType: "decision" | "architecture" | "unresolved_issue" | "context";
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface McpKeyRecord {
  id: string;
  userId: string;
  label: string;
  prefix: string;
  keyHash: string;
  createdAt: string;
  revokedAt?: string;
}
