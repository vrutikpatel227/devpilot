<div align="center">

<img src="docs/images/devpilot-architecture-banner.jpg" alt="DevPilot AI Agent Orchestration Architecture" width="100%" />

# DevPilot — AI-Powered Autonomous Software Development Platform

**1 Central Orchestrator • 23 Specialist AI Agents • SafeGuard Security • DevBridge MCP**

[![Live Frontend](https://img.shields.io/badge/Live_App-Render-00E5C3?style=for-the-badge)](https://devpilot-frontend-ghjg.onrender.com)
[![Live Backend](https://img.shields.io/badge/API_%26_MCP-Live-10D981?style=for-the-badge)](https://devpilot-5j2n.onrender.com/api/health)
[![MCP Ready](https://img.shields.io/badge/Protocol-MCP_Streamable_HTTP-6385FF?style=for-the-badge)](#-how-it-works-end-to-end-workflow)

</div>

---

## What is DevPilot?

**DevPilot** is a production-grade AI Software Development Platform where **one central Orchestrator** coordinates **23 specialized AI agents** to plan, architect, build, debug, test, review, and deploy real software projects.

Unlike a basic chatbot, DevPilot gives you:
- **ChatGPT-Grade AI Workspace (`/workspace`):** Chat naturally, attach **PDFs, images, and code files**, create files, run commands, manage multiple chat sessions, and approve changes inline.
- **Live Agent Monitor (`/live`):** Watch in real time (via Server-Sent Events) which specialist agent is currently **Active**, **Waiting Approval**, or **Completed**, with exact timestamps and numbered execution sequence.
- **VS Code-Style Code Workspace (`/code`):** Browse project folders, view files with **VS Code Dark+ syntax highlighting**, edit code, and save directly through DevBridge.
- **External AI Support (`/connect`):** Connect **ChatGPT, Claude, or Cursor** via a 1-click MCP URL, or connect **Free & Paid AI Providers** (OpenRouter, Groq, Mistral, Together AI, DeepSeek, OpenAI, Anthropic, Gemini) directly from the dashboard with **zero `.env` editing required**.
- **Full GitHub & Hosting Automation (`/github`, `/deployment`):** Connect your GitHub account token, create new repos, commit safely on non-`main` branches, open Pull Requests, and trigger **20+ hosting deploy hooks** (Render, Vercel, Netlify, Railway, Fly.io, AWS, Coolify, etc.).

---

## How It Works (End-to-End Workflow)

```mermaid
flowchart LR
    A["User / ChatGPT / AI Workspace"] -->|"1. Prompt or MCP Call"| B["DevPilot Core (Orchestrator + 23 Agents)"]
    B -->|"2. Plan & Delegate"| C["Live SSE Stream (/live & /tasks)"]
    B -->|"3. Risky Write / CLI / Deploy"| D["SafeGuard Approval Gate (APR-*)"]
    D -->|"4. User Approves"| E["DevBridge MCP (21 Local Tools)"]
    E -->|"5. Real Execution"| F["Authorized Workspace / GitHub / Hosting"]
    F -->|"6. Verified Logs & Results"| A
```

### Step-by-Step Execution Flow

| Step | Stage | What Happens |
| :--- | :--- | :--- |
| **1** | **Prompt & Context** | You send a request in **AI Workspace**, **ChatGPT**, **Claude**, or **Cursor** (with optional PDFs, screenshots, or project context). |
| **2** | **Orchestration & Planning** | **DevPilot Core** breaks the goal into dependency-ordered tasks and delegates to specialists (**Project Planner**, **Code Architect**, **Frontend**, **Backend**, **Database**, **Debugger**, **Testing**, **Code Reviewer**, **Deployment**). |
| **3** | **Live Tracking (SSE)** | Every agent status (`Working`, `Waiting Approval`, `Completed`, `Failed`) streams live to **Live Agents (`/live`)** and **Tasks (`/tasks`)** without refreshing. |
| **4** | **SafeGuard Approval Gate** | Before any file write, terminal command, database migration, Git push, or production deploy runs, **SafeGuard** holds it as an approval request (`APR-*`) showing the exact diff or command. |
| **5** | **DevBridge Execution** | Once you click **Approve**, DevPilot immediately executes the operation through **DevBridge MCP** inside your authorized workspace folder (or commits safely to a `devpilot/*` GitHub branch). |
| **6** | **Verification & Audit** | **Testing & Debugger Agents** run real checks, **Secret Masker** redacts sensitive tokens, and **RunLog** saves the complete audit trail to **Neon PostgreSQL**. |

---

## DevPilot + DevBridge + MCP (How They Work Together)

| Component | Role | Responsibility |
| :--- | :--- | :--- |
| **MCP** | Universal Bridge | Connects ChatGPT, Claude, or Cursor securely to DevPilot & DevBridge over Streamable HTTP. |
| **DevPilot** | Brain & Control Tower | Plans projects, runs 23 specialist agents, enforces SafeGuard approvals, and streams live UI updates. |
| **DevBridge** | Hands / Local Executor | Runs 21 workspace tools to read/write real files and execute terminal commands inside your authorized folder. |

> **Zero-`.env` Dashboard Setup:** Configure **AI Providers**, **DevBridge MCP URL**, **Neon PostgreSQL**, **GitHub Token**, and **Hosting Deploy Hooks** directly from the Dashboard UI (persisted in Neon PostgreSQL; `.env` remains an optional fallback).

---

## Repository Structure

```text
devpilot/
├── backend/                 # Express + TypeScript + MCP SDK + SafeGuard + Neon store
│   ├── src/
│   │   ├── agents/          # Central Orchestrator & 23-agent registry
│   │   ├── config/          # Zod-validated environment configuration
│   │   ├── db/              # Neon PostgreSQL store, app_settings & SQL migrations
│   │   ├── mcp/             # Streamable HTTP MCP server & 15+ DevPilot tools
│   │   ├── security/        # SafeGuard approval gate & Secret Masker
│   │   └── services/        # Auth, DevBridge client, GitHub, LLM adapter, SSE Event Bus, RunLog
│   └── tests/               # Vitest security & integration tests
├── frontend/                # Next.js 16 + TypeScript + Tailwind + Framer Motion (23 routes)
├── docs/                    # Architecture diagrams, PDF user manuals & technical guides
└── render.yaml              # Render Blueprint for backend + frontend
```

---

## Quick Start (Local Development)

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
3. Open `http://localhost:3000/auth` to sign up, then visit `/connect` to link your AI provider, MCP key, and DevBridge MCP URL.

---

## Documentation & PDF Guides

- [Master User Manual (PDF)](docs/07_DevPilot_Master_User_Manual.pdf)
- [System Architecture & Workflow Blueprint (PDF)](docs/DevPilot_Architecture_and_Workflow.pdf)
- [Architecture & 23 Specialist Agents](docs/ARCHITECTURE_AND_AGENTS.md)
- [MCP Tools & DevBridge Integration](docs/MCP_AND_DEVBRIDGE.md)
- [Database, Security, Testing & Deployment](docs/DATABASE_SECURITY_DEPLOYMENT.md)
