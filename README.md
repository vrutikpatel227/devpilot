# DevPilot — AI-Powered Autonomous Software Development Platform

DevPilot is a modular Model Context Protocol (MCP) platform that coordinates an AI software development team (Orchestrator + 23 specialist agents) to plan, build, debug, test, review, document, and deploy software projects while enforcing strict SafeGuard approvals.

## Key Capabilities

- **One Interface, 23 Specialist Agents**: Coordinates ProjectPlanner, CodeArchitect, UI/UX, Frontend, Backend, Database, Debugger, Testing, Code Review, GitHub, Deployment, SafeGuard, and RunLog agents.
- **ChatGPT / Cursor / Claude MCP Integration**: Connects via Streamable HTTP (`/mcp` with Bearer key or `/mcp/:mcpKey` for custom ChatGPT connectors) using keys generated in the dashboard.
- **DevBridge MCP Integration**: Delegates authorized local/workspace file and terminal operations to your existing DevBridge MCP server without duplicating or bypassing it.
- **SafeGuard Security Layer**: Read-only by default; blocks path traversal, dangerous commands, secret exposure, and direct `main` branch edits; requires explicit approval before writes, commands, migrations, pushes, or production deploys.
- **Neon PostgreSQL Persistence**: Stores users, projects, tasks, approvals, audit logs, and hashed MCP keys in Neon PostgreSQL.

## Repository Structure

```text
devpilot/
├── backend/                 # Express + TypeScript + MCP SDK + SafeGuard + Neon store
│   ├── src/
│   │   ├── agents/          # Orchestrator & 23-agent registry
│   │   ├── config/          # Zod-validated environment configuration
│   │   ├── db/              # Neon PostgreSQL store & SQL migrations
│   │   ├── mcp/             # Streamable HTTP MCP server & tools
│   │   ├── security/        # SafeGuard & secret masker
│   │   └── services/        # Auth, DevBridge client, GitHub, LLM adapter, RunLog
│   └── tests/               # Vitest security & integration tests
├── frontend/                # Next.js 16 + TypeScript + Tailwind + Framer Motion
├── docs/                    # Architecture, MCP, DevBridge, Security, Testing & PDF guides
└── render.yaml              # Render Blueprint for backend + frontend
```

## Quick Start (Local)

1. **Backend (`backend/`)**
   ```bash
   cd backend
   cp .env.example .env
   pnpm install
   pnpm run build
   pnpm run start
   ```
2. **Frontend (`frontend/`)**
   ```bash
   cd frontend
   cp .env.example .env.local
   pnpm install
   pnpm run build
   pnpm run start
   ```
3. Open `http://localhost:3000/auth` to create an account, then visit `/connect` to generate an MCP key or configure Neon / AI providers.

## Documentation Guides

- [Architecture & 23 Specialist Agents](docs/ARCHITECTURE_AND_AGENTS.md)
- [MCP Tools & DevBridge Integration](docs/MCP_AND_DEVBRIDGE.md)
- [Database, Security, Testing & Deployment](docs/DATABASE_SECURITY_DEPLOYMENT.md)
- [DevPilot + DevBridge Visual Guide (PDF)](docs/DevPilot_and_DevBridge_How_They_Work_Together.pdf)
