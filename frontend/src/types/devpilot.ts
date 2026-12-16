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

export type AgentCategory =
  | "Core"
  | "Planning & Design"
  | "Engineering"
  | "Quality & Security"
  | "Operations";

export interface Project {
  id: string;
  name: string;
  description: string;
  workspacePath: string;
  repositoryUrl: string;
  branch: string;
  framework: string;
  databaseProvider: "Supabase PostgreSQL" | "Neon PostgreSQL" | "SQLite";
  status: "Healthy" | "Needs Attention" | "Building" | "Idle";
  healthScore: number;
  lastActive: string;
  devBridgeConnected: boolean;
  techStack: string[];
}

export interface SpecialistAgent {
  id: string;
  name: string;
  role: string;
  category: AgentCategory;
  description: string;
  capabilities: string[];
  enabled: boolean;
  status: "Active" | "Idle" | "Waiting Approval" | "Disabled";
  currentTask?: string;
  tasksCompleted: number;
  avgDuration: string;
}

export interface DevTask {
  id: string;
  projectId: string;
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

export interface ApprovalRequest {
  id: string;
  taskId: string;
  projectId: string;
  projectName: string;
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
}

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: "image" | "pdf" | "text";
  dataUrl?: string;
  textContent?: string;
}

export interface ChatMessage {
  id: string;
  projectId: string;
  role: "user" | "orchestrator" | "system";
  content: string;
  timestamp: string;
  attachments?: ChatAttachment[];
  planSteps?: {
    step: number;
    agent: string;
    summary: string;
    status: TaskStatus;
  }[];
  approvalId?: string;
  isSimulated?: boolean;
}

export interface MockFileNode {
  id: string;
  name: string;
  path: string;
  type: "file" | "folder";
  language?: string;
  modified?: boolean;
  content?: string;
  originalContent?: string;
  children?: MockFileNode[];
}

export interface TestSuite {
  id: string;
  projectId: string;
  name: string;
  framework: "Vitest" | "Playwright" | "Pytest";
  total: number;
  passed: number;
  failed: number;
  duration: string;
  lastRun: string;
  status: "Passed" | "Failed" | "Running";
}

export interface ErrorReport {
  id: string;
  projectId: string;
  taskId: string;
  filePath: string;
  line: number;
  title: string;
  message: string;
  severity: SeverityLevel;
  explanationEn: string;
  explanationHinglish: string;
  consequences: string;
  suggestedFix: string;
  status: "Open" | "Fix Proposed" | "Resolved";
}

export interface GitHubBranch {
  name: string;
  isProtected: boolean;
  ahead: number;
  behind: number;
  lastCommit: string;
  author: string;
  updatedAt: string;
}

export interface GitHubPR {
  id: number;
  title: string;
  branch: string;
  baseBranch: string;
  status: "Open" | "Draft" | "Merged";
  checksStatus: "Passing" | "Failing" | "Pending";
  author: string;
  updatedAt: string;
  filesChanged: number;
}

export interface WorkflowRun {
  id: string;
  name: string;
  branch: string;
  status: "Success" | "Failed" | "In Progress";
  duration: string;
  triggeredAt: string;
  failureSummary?: string;
}

export interface DeploymentRecord {
  id: string;
  projectId: string;
  provider: "Vercel" | "Render";
  environment: "Preview" | "Production";
  branch: string;
  commitHash: string;
  status: "Ready" | "Building" | "Failed" | "Awaiting Approval";
  url: string;
  createdAt: string;
  duration: string;
  logs: string[];
}

export interface AuditLogEntry {
  id: string;
  projectId: string;
  projectName: string;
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

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: "info" | "success" | "warning" | "error";
}
