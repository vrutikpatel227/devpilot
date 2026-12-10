# Database, Security, Testing & Deployment Guide

## 1. Neon PostgreSQL Schema

Schema migrations live in `backend/src/db/migrations/001_initial_schema.sql` and run automatically on backend startup when `DATABASE_URL` is configured.

Tables: `users`, `projects`, `agents`, `tasks`, `agent_runs`, `approvals`, `runs`, `errors`, `patches`, `audit_log`, `mcp_keys`, `project_memory`.

## 2. Security & SafeGuard Rules

- **Read-Only Default**: File writes, terminal commands, migrations, pushes, and production deployments require an unconsumed `Approved` record.
- **Workspace Boundary**: `SafeGuard.resolveWorkspacePath` blocks `..` traversal and paths outside the authorized workspace.
- **Blocked Commands**: `format`, `rm -rf /`, `del /s`, `printenv`, `process.env`, remote `curl | sh`, and `Invoke-Expression` are blocked.
- **Secret Masking**: `maskSecrets()` redacts API keys, Bearer tokens, and PostgreSQL connection strings before logging.
- **Git Protection**: Direct writes/pushes to `main` or `master` are blocked.

## 3. Running Tests

```bash
cd backend
pnpm test
pnpm run typecheck
pnpm run build
```

Test suites:
- `backend/tests/security.test.ts`: SafeGuard policies, secret masking, prompt-injection boundaries.
- `backend/tests/integration.test.ts`: Auth, account deletion, MCP key auth + revocation, orchestrator planning, offline DevBridge handling.

## 4. Render Deployment (`render.yaml`)

- **Backend Service**: Root `backend`, Build `pnpm install --frozen-lockfile && pnpm run build`, Start `pnpm run start`.
  - Required env: `DATABASE_URL`, `DATABASE_PROVIDER=neon`, `DEVPILOT_JWT_SECRET`, `CORS_ORIGIN`.
  - Optional env: `DEVBRIDGE_MCP_URL`, `AI_API_KEY`, `GITHUB_TOKEN`.
- **Frontend Service**: Root `frontend`, Build `pnpm install --frozen-lockfile && pnpm run build`, Start `pnpm run start`.
  - Required env: `NEXT_PUBLIC_API_URL`.

## 5. Troubleshooting

- **401 on `/mcp`**: Ensure you generated an active `dp_live_...` key in `/connect` and passed it via `Authorization: Bearer <key>` or `/mcp/<key>`.
- **CORS error in browser**: Ensure `CORS_ORIGIN` on the backend matches the exact frontend URL (no trailing slash).
- **DevBridge offline**: Verify `DEVBRIDGE_MCP_URL` is reachable from the backend host and check `/api/devbridge/connect`.
