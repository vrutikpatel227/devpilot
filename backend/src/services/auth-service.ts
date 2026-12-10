import crypto from "node:crypto";
import { env } from "../config/env";
import { DataStore } from "../db/store";
import { McpKeyRecord, UserRecord } from "../types/domain";

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export class AuthService {
  constructor(private readonly store: DataStore) {}

  hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString("hex");
    const derived = crypto.scryptSync(password, salt, 64).toString("hex");
    return `${salt}:${derived}`;
  }

  verifyPassword(password: string, storedHash: string): boolean {
    const [salt, keyHex] = storedHash.split(":");
    if (!salt || !keyHex) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(keyHex, "hex");
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  }

  signToken(payload: { sub: string; email: string; name: string }): string {
    const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24;
    const body = base64url(JSON.stringify({ ...payload, exp }));
    const signature = crypto
      .createHmac("sha256", env.DEVPILOT_JWT_SECRET)
      .update(`${header}.${body}`)
      .digest();
    return `${header}.${body}.${base64url(signature)}`;
  }

  verifyToken(
    token: string
  ): { sub: string; email: string; name: string } | null {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expectedSig = base64url(
      crypto
        .createHmac("sha256", env.DEVPILOT_JWT_SECRET)
        .update(`${header}.${body}`)
        .digest()
    );
    if (sig !== expectedSig) return null;
    try {
      const parsed = JSON.parse(
        Buffer.from(body, "base64url").toString("utf8")
      ) as { sub: string; email: string; name: string; exp: number };
      if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
      return { sub: parsed.sub, email: parsed.email, name: parsed.name };
    } catch {
      return null;
    }
  }

  async register(email: string, password: string, name: string) {
    const existing = await this.store.findUserByEmail(email);
    if (existing) {
      throw new Error("An account with this email already exists.");
    }
    const user: UserRecord = {
      id: crypto.randomUUID(),
      email,
      name,
      passwordHash: this.hashPassword(password),
      createdAt: new Date().toISOString(),
    };
    await this.store.createUser(user);
    const token = this.signToken({
      sub: user.id,
      email: user.email,
      name: user.name,
    });
    return {
      user: { id: user.id, email: user.email, name: user.name },
      token,
    };
  }

  async login(email: string, password: string) {
    const user = await this.store.findUserByEmail(email);
    if (!user || !this.verifyPassword(password, user.passwordHash)) {
      throw new Error("Invalid email or password.");
    }
    const token = this.signToken({
      sub: user.id,
      email: user.email,
      name: user.name,
    });
    return {
      user: { id: user.id, email: user.email, name: user.name },
      token,
    };
  }

  hashMcpKey(rawKey: string): string {
    return crypto.createHash("sha256").update(rawKey).digest("hex");
  }

  async generateMcpKey(userId: string, label: string) {
    const rawKey = `dp_live_${crypto.randomBytes(24).toString("hex")}`;
    const record: McpKeyRecord = {
      id: crypto.randomUUID(),
      userId,
      label: label.trim() || "ChatGPT / MCP Client",
      prefix: `${rawKey.slice(0, 14)}...${rawKey.slice(-4)}`,
      keyHash: this.hashMcpKey(rawKey),
      createdAt: new Date().toISOString(),
    };
    await this.store.saveMcpKey(record);
    return {
      rawKey,
      key: {
        id: record.id,
        label: record.label,
        prefix: record.prefix,
        createdAt: record.createdAt,
      },
    };
  }

  async listMcpKeys(userId?: string) {
    const keys = await this.store.listMcpKeys(userId);
    return keys.map((k) => ({
      id: k.id,
      label: k.label,
      prefix: k.prefix,
      createdAt: k.createdAt,
      revokedAt: k.revokedAt,
    }));
  }

  async revokeMcpKey(id: string) {
    const existing = await this.store.getMcpKey(id);
    if (!existing) return null;
    const updated: McpKeyRecord = {
      ...existing,
      revokedAt: new Date().toISOString(),
    };
    await this.store.saveMcpKey(updated);
    return {
      id: updated.id,
      label: updated.label,
      prefix: updated.prefix,
      createdAt: updated.createdAt,
      revokedAt: updated.revokedAt,
    };
  }

  async deleteAccount(userId: string): Promise<boolean> {
    return this.store.deleteUser(userId);
  }

  async verifyMcpBearer(
    authHeader?: string
  ): Promise<{ authorized: boolean; userId: string | null }> {
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return { authorized: false, userId: null };
    }
    const token = authHeader.slice("Bearer ".length).trim();
    if (!token) return { authorized: false, userId: null };

    if (env.DEVPILOT_MCP_API_KEY && token === env.DEVPILOT_MCP_API_KEY) {
      return { authorized: true, userId: null };
    }

    const hash = this.hashMcpKey(token);
    const found = await this.store.findActiveMcpKeyByHash(hash);
    if (!found) return { authorized: false, userId: null };
    return { authorized: true, userId: found.userId };
  }
}
