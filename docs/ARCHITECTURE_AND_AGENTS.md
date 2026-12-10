# DevPilot Architecture & Specialist Agent System

## High-Level Flow

```text
User (ChatGPT / Cursor / Claude / Web Dashboard)
  ↓
DevPilot MCP Server & REST API
  ↓
DevPilot Orchestrator (Intent Analysis & Task Planning)
  ↓
Specialist Agent Team (Only required agents activated)
  ↓
SafeGuard Security & Approval Layer
  ↓
Tool Execution Manager → Existing DevBridge MCP / GitHub / Hosting
  ↓
RunLog & Neon PostgreSQL
```

## Core Components

1. **DevPilot Orchestrator** (`backend/src/agents/orchestrator.ts`): Parses user intent, resolves project & user UUIDs, selects only the required specialists, creates dependency-ordered tasks, and verifies completion.
2. **Specialist Agent Registry** (`backend/src/agents/registry.ts`): Registers 23 modular specialists across 5 categories (`Core`, `Planning & Design`, `Engineering`, `Quality & Security`, `Operations`).
3. **Tool Execution Manager** (`backend/src/services/tool-manager.ts`): Validates every tool call through SafeGuard, generates `APR-...` approval records when required, routes execution to DevBridge, and records masked logs in RunLog.
4. **SafeGuard** (`backend/src/security/safeguard.ts`): Mandatory gate enforcing read-only defaults, workspace path boundaries, dangerous command blocking, secret masking, and prompt-injection wrapping.
5. **RunLog** (`backend/src/services/runlog.ts`): Stores secret-masked audit records for every tool invocation and approval decision.

## Specialist Agents (23)

- **Core**: DevPilot Orchestrator, SafeGuard Agent, RunLog and Memory Agent
- **Planning & Design**: ProjectPlanner, CodeArchitect, UI/UX Design, Repository Analysis, Documentation
- **Engineering**: Frontend Development, Backend Development, Database, API & Integration, Code Generation & Refactoring
- **Quality & Security**: Debugger, Testing and QA, Code Review, Performance Optimization, Security, Error Explainer (English & Hinglish)
- **Operations**: File and Workspace, Terminal and Command, Git and GitHub, Deployment and DevOps
