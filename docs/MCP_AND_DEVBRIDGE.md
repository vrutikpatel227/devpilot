# MCP Tools & DevBridge Integration Guide

## Connecting AI Clients to DevPilot

DevPilot exposes a Streamable HTTP MCP server at `/mcp`:

1. Sign in to the DevPilot dashboard and open `/connect` (or `/settings`).
2. Click **Generate MCP Key Now** to generate a `dp_live_...` key (stored as a SHA-256 hash in `mcp_keys`).
3. Connect using either:
   - **Bearer Header (Cursor / Claude Desktop)**:
     `URL: https://<backend-host>/mcp` with `Authorization: Bearer <dp_live_key>`
   - **Direct URL (ChatGPT Custom MCP Plugin)**:
     `https://<backend-host>/mcp/<dp_live_key>`

## Available MCP Tools

| Tool | Purpose | SafeGuard Policy |
| :--- | :--- | :--- |
| `devpilot_create_plan` | Analyze request & create specialist tasks | Allowed |
| `devpilot_list_agents` | List all 23 specialist agents | Allowed |
| `devpilot_get_task_status` | Query task status & outputs | Allowed |
| `devpilot_project_summary` | Project metadata & task count | Allowed |
| `devpilot_explain_error` | Explain error (English / Hinglish) | Allowed |
| `devpilot_read_file` | Read workspace file via DevBridge | Workspace-restricted |
| `devpilot_create_file` | Write file via DevBridge | Requires Approval (`APR-...`) |
| `devpilot_run_command` | Run command via DevBridge | Requires Approval (`APR-...`) |
| `devpilot_get_pending_approvals` | List pending SafeGuard approvals | Allowed |
| `devpilot_approve_action` | Approve pending `APR-...` in chat | Audited in RunLog |
| `devpilot_reject_action` | Reject pending `APR-...` in chat | Audited in RunLog |
| `devpilot_get_audit_log` | Fetch secret-masked audit trail | Allowed |
| `devpilot_list_repositories` | List GitHub repos (requires `GITHUB_TOKEN`) | Read-only |

## How DevPilot & DevBridge Work Together

- **DevPilot** is the intelligence, planning, task-tracking, and SafeGuard approval layer.
- **DevBridge** (`DEVBRIDGE_MCP_URL`) is the authorized local/workspace execution layer.
- When `DEVBRIDGE_MCP_URL` is configured, DevPilot discovers DevBridge's exposed tools (`list_files`, `read_file`, `write_file`, `create_file`, `run_command`, etc.) and forwards only SafeGuard-approved calls.
- If DevBridge is offline, DevPilot returns an explicit `DevBridge unavailable` error and never claims local execution succeeded.
