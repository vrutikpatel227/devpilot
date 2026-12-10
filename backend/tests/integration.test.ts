import { describe, expect, it } from "vitest";
import request from "supertest";
import { app, toolManager } from "../src/index";

describe("DevPilot Backend Integration & MCP Auth", () => {
  it("reports accurate system health via GET /api/health", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.service).toBe("devpilot-backend");
  });

  it("registers and logs in a user with hashed credentials", async () => {
    const email = `tester-${Date.now()}@devpilot.dev`;
    const reg = await request(app)
      .post("/api/auth/register")
      .send({ email, password: "strong-password-123", name: "Tester" });
    expect(reg.status).toBe(201);
    expect(reg.body.token).toBeTruthy();

    const login = await request(app)
      .post("/api/auth/login")
      .send({ email, password: "strong-password-123" });
    expect(login.status).toBe(200);
    expect(login.body.user.email).toBe(email);

    const badLogin = await request(app)
      .post("/api/auth/login")
      .send({ email, password: "wrong-password" });
    expect(badLogin.status).toBe(401);

    const me = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${reg.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(email);

    const proj = await request(app)
      .post("/api/projects")
      .set("Authorization", `Bearer ${reg.body.token}`)
      .send({ name: "Test Delete Proj" });
    expect(proj.status).toBe(201);

    const delProj = await request(app)
      .delete(`/api/projects/${proj.body.project.id}`)
      .set("Authorization", `Bearer ${reg.body.token}`);
    expect(delProj.status).toBe(200);

    const delAcc = await request(app)
      .delete("/api/auth/account")
      .set("Authorization", `Bearer ${reg.body.token}`);
    expect(delAcc.status).toBe(200);
    expect(delAcc.body.deleted).toBe(true);

    const afterDel = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${reg.body.token}`);
    expect(afterDel.status).toBe(404);
  });

  it("enforces generated MCP Bearer keys on /mcp and supports revocation", async () => {
    const unauth = await request(app).post("/mcp").send({});
    expect(unauth.status).toBe(401);

    const reg = await request(app)
      .post("/api/auth/register")
      .send({
        email: `mcp-${Date.now()}@devpilot.dev`,
        password: "strong-password-123",
        name: "MCP Owner",
      });

    const keyResp = await request(app)
      .post("/api/mcp-keys")
      .set("Authorization", `Bearer ${reg.body.token}`)
      .send({ label: "Vitest MCP Client" });
    expect(keyResp.status).toBe(201);
    const { rawKey, key } = keyResp.body as {
      rawKey: string;
      key: { id: string; prefix: string };
    };
    expect(rawKey.startsWith("dp_live_")).toBe(true);

    const initResp = await request(app)
      .post("/mcp")
      .set("Authorization", `Bearer ${rawKey}`)
      .set("Accept", "application/json, text/event-stream")
      .send({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "vitest", version: "1.0.0" },
        },
      });
    expect(initResp.status).toBe(200);

    const revokeResp = await request(app)
      .delete(`/api/mcp-keys/${key.id}`)
      .set("Authorization", `Bearer ${reg.body.token}`);
    expect(revokeResp.status).toBe(200);

    const afterRevoke = await request(app)
      .post("/mcp")
      .set("Authorization", `Bearer ${rawKey}`)
      .send({});
    expect(afterRevoke.status).toBe(401);
  });

  it("creates dependency-ordered tasks for specialist agents via orchestrator", async () => {
    const unauthPlan = await request(app)
      .post("/api/orchestrator/plan")
      .send({ projectId: "proj-default", request: "Test" });
    expect(unauthPlan.status).toBe(401);

    const reg = await request(app)
      .post("/api/auth/register")
      .send({
        email: `orch-${Date.now()}@devpilot.dev`,
        password: "strong-password-123",
        name: "Orch User",
      });

    const res = await request(app)
      .post("/api/orchestrator/plan")
      .set("Authorization", `Bearer ${reg.body.token}`)
      .send({
        projectId: "proj-default",
        request: "Build a backend REST API with Neon database and tests",
      });
    expect(res.status).toBe(201);
    expect(Array.isArray(res.body.tasks)).toBe(true);
    expect(res.body.tasks.length).toBeGreaterThanOrEqual(3);
  });

  it("holds unapproved write operations in SafeGuard and fails honestly when DevBridge is offline", async () => {
    const blockedWrite = await toolManager.executeDevBridgeTool({
      userId: "user-local",
      projectId: "proj-default",
      agentName: "Frontend Development Agent",
      toolName: "write_file",
      category: "write_file",
      args: { path: "src/test.ts", content: "export const x = 1;" },
      targetPath: "src/test.ts",
    });
    expect(blockedWrite.ok).toBe(false);
    expect(blockedWrite.requiresApproval).toBe(true);
    expect(blockedWrite.approvalId).toBeTruthy();

    // Read-only operation when DevBridge is offline must return ok: false (never fake success)
    const offlineRead = await toolManager.executeDevBridgeTool({
      userId: "user-local",
      projectId: "proj-default",
      agentName: "File and Workspace Agent",
      toolName: "read_file",
      category: "read_file",
      args: { path: "package.json" },
      targetPath: "package.json",
    });
    expect(offlineRead.ok).toBe(false);
    expect(offlineRead.error).toContain("DevBridge");
  });

  it("configures runtime LLM from dashboard without exposing raw API keys", async () => {
    const setRes = await request(app)
      .post("/api/config/llm")
      .send({
        provider: "openai",
        model: "gpt-4o",
        apiKey: "sk-test-secret-key-123456",
      });
    expect(setRes.status).toBe(200);
    expect(setRes.body.configured).toBe(true);
    expect(setRes.body.source).toBe("dashboard");
    expect(JSON.stringify(setRes.body)).not.toContain("sk-test-secret-key-123456");

    const clrRes = await request(app).delete("/api/config/llm");
    expect(clrRes.status).toBe(200);
    expect(clrRes.body.configured).toBe(false);
  });
});
