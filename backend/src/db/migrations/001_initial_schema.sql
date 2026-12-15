-- DevPilot Initial PostgreSQL Schema (Supabase / Neon compatible)
-- Includes user-level isolation, indexes, and Row Level Security.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  name text NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS projects (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  workspace_path text NOT NULL,
  repository_url text NOT NULL DEFAULT '',
  branch text NOT NULL DEFAULT 'devpilot/init',
  framework text NOT NULL DEFAULT 'TypeScript',
  database_provider text NOT NULL DEFAULT 'Supabase PostgreSQL',
  status text NOT NULL DEFAULT 'Idle',
  health_score integer NOT NULL DEFAULT 100,
  tech_stack jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agents (
  id text PRIMARY KEY,
  name text NOT NULL,
  role text NOT NULL,
  category text NOT NULL,
  description text NOT NULL,
  capabilities jsonb NOT NULL DEFAULT '[]'::jsonb,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tasks (
  id text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_task_id text,
  title text NOT NULL,
  description text NOT NULL,
  user_request text NOT NULL,
  assigned_agent text NOT NULL,
  dependencies jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'Pending',
  priority text NOT NULL DEFAULT 'Medium',
  approval_required boolean NOT NULL DEFAULT false,
  output text,
  error_details text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS agent_runs (
  id text PRIMARY KEY,
  task_id text NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  agent_name text NOT NULL,
  input_summary text NOT NULL,
  output_summary text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'In Progress',
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS approvals (
  id text PRIMARY KEY,
  task_id text NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action_type text NOT NULL,
  title text NOT NULL,
  what_will_happen text NOT NULL,
  affected_resources jsonb NOT NULL DEFAULT '[]'::jsonb,
  why_required text NOT NULL,
  potential_consequences text NOT NULL,
  command_or_diff_preview text,
  requested_by_agent text NOT NULL,
  status text NOT NULL DEFAULT 'Pending',
  consumed boolean NOT NULL DEFAULT false,
  requested_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz
);

CREATE TABLE IF NOT EXISTS runs (
  id text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status text NOT NULL DEFAULT 'In Progress',
  summary text NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS errors (
  id text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  task_id text REFERENCES tasks(id) ON DELETE SET NULL,
  file_path text NOT NULL,
  line integer NOT NULL DEFAULT 1,
  message text NOT NULL,
  severity text NOT NULL DEFAULT 'Medium',
  explanation text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Open',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS patches (
  id text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  task_id text NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  diff_text text NOT NULL,
  branch_name text NOT NULL,
  status text NOT NULL DEFAULT 'Proposed',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id text PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  project_id text REFERENCES projects(id) ON DELETE CASCADE,
  task_id text,
  agent_name text NOT NULL,
  tool_name text NOT NULL,
  action_summary text NOT NULL,
  input_summary text NOT NULL,
  result_summary text NOT NULL,
  approved_by_user boolean,
  secrets_masked boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'Success',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mcp_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

CREATE TABLE IF NOT EXISTS project_memory (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  memory_type text NOT NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for frequently queried fields
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_project_status ON tasks(project_id, status);
CREATE INDEX IF NOT EXISTS idx_approvals_project_status ON approvals(project_id, status);
CREATE INDEX IF NOT EXISTS idx_audit_log_project_created ON audit_log(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_project_memory_project ON project_memory(project_id);

-- Row Level Security (Supabase / Postgres)
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE mcp_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_memory ENABLE ROW LEVEL SECURITY;

-- Idempotent column upgrades for existing tables
ALTER TABLE users ADD COLUMN IF NOT EXISTS name text NOT NULL DEFAULT 'Developer';
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash text NOT NULL DEFAULT '';
DELETE FROM users WHERE password_hash = '';

ALTER TABLE projects ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS branch text NOT NULL DEFAULT 'devpilot/init';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS database_provider text NOT NULL DEFAULT 'Neon PostgreSQL';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS health_score integer NOT NULL DEFAULT 100;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS tech_stack jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS user_request text NOT NULL DEFAULT '';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS dependencies jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS approval_required boolean NOT NULL DEFAULT false;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS output text;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS error_details text;

ALTER TABLE approvals ADD COLUMN IF NOT EXISTS project_id text;
ALTER TABLE approvals ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT '';
ALTER TABLE approvals ADD COLUMN IF NOT EXISTS what_will_happen text NOT NULL DEFAULT '';
ALTER TABLE approvals ADD COLUMN IF NOT EXISTS affected_resources jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE approvals ADD COLUMN IF NOT EXISTS why_required text NOT NULL DEFAULT '';
ALTER TABLE approvals ADD COLUMN IF NOT EXISTS potential_consequences text NOT NULL DEFAULT '';
ALTER TABLE approvals ADD COLUMN IF NOT EXISTS command_or_diff_preview text;
ALTER TABLE approvals ADD COLUMN IF NOT EXISTS requested_by_agent text NOT NULL DEFAULT 'DevPilot Agent';
ALTER TABLE approvals ADD COLUMN IF NOT EXISTS consumed boolean NOT NULL DEFAULT false;
ALTER TABLE approvals ADD COLUMN IF NOT EXISTS requested_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE approvals ADD COLUMN IF NOT EXISTS pending_payload jsonb;

ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS action_summary text NOT NULL DEFAULT '';
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS secrets_masked boolean NOT NULL DEFAULT true;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'Success';
