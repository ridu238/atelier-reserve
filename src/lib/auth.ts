import crypto from "node:crypto";
import { cookies } from "next/headers";
import { INACTIVITY_TIMEOUT_MS } from "./constants";
import { getDb } from "./db";

export const SESSION_COOKIE_NAME = "atelier_session";

function getSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    "atelier-reserve-fallback-dev-secret-do-not-use-in-prod"
  );
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function hashSessionToken(token: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(token)
    .digest("hex");
}

export interface SessionPayload {
  sessionId: string;
  userId: string | null;
  role: "guest" | "customer" | "admin";
  displayName: string;
  lastActivityAt: number;
  expiresAt: number;
}

export function createSessionRecord(params: {
  userId: string | null;
  role: "guest" | "customer" | "admin";
  displayName: string;
}): { rawToken: string; session: SessionPayload } {
  const db = getDb();
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(rawToken);
  const sessionId = crypto.randomUUID();
  const now = Date.now();
  const expiresAt = now + 24 * 60 * 60 * 1000; // hard max 24h, inactivity cap 5m

  db.prepare(
    `INSERT INTO sessions (session_id, user_id, token_hash, role, display_name, last_activity_at, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    sessionId,
    params.userId,
    tokenHash,
    params.role,
    params.displayName,
    now,
    expiresAt,
    now
  );

  return {
    rawToken,
    session: {
      sessionId,
      userId: params.userId,
      role: params.role,
      displayName: params.displayName,
      lastActivityAt: now,
      expiresAt,
    },
  };
}

export function getSessionFromToken(
  rawToken: string | undefined,
  touchActivity = true
): { session: SessionPayload | null; expiredReason?: "inactivity" | "expired" } {
  if (!rawToken) return { session: null };
  const db = getDb();
  const tokenHash = hashSessionToken(rawToken);
  const row = db
    .prepare(
      `SELECT session_id, user_id, role, display_name, last_activity_at, expires_at
       FROM sessions WHERE token_hash = ?`
    )
    .get(tokenHash) as
    | {
        session_id: string;
        user_id: string | null;
        role: "guest" | "customer" | "admin";
        display_name: string;
        last_activity_at: number;
        expires_at: number;
      }
    | undefined;

  if (!row) return { session: null };

  const now = Date.now();
  if (now > row.expires_at) {
    db.prepare(`DELETE FROM sessions WHERE session_id = ?`).run(row.session_id);
    return { session: null, expiredReason: "expired" };
  }

  if (now - row.last_activity_at > INACTIVITY_TIMEOUT_MS) {
    db.prepare(`DELETE FROM sessions WHERE session_id = ?`).run(row.session_id);
    return { session: null, expiredReason: "inactivity" };
  }

  let lastActivityAt = row.last_activity_at;
  if (touchActivity) {
    lastActivityAt = now;
    db.prepare(
      `UPDATE sessions SET last_activity_at = ? WHERE session_id = ?`
    ).run(now, row.session_id);
  }

  return {
    session: {
      sessionId: row.session_id,
      userId: row.user_id,
      role: row.role,
      displayName: row.display_name,
      lastActivityAt,
      expiresAt: row.expires_at,
    },
  };
}

export async function getCurrentSession(touchActivity = true) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getSessionFromToken(token, touchActivity);
}

export async function requireAdminSession() {
  const result = await getCurrentSession(true);
  if (!result.session) {
    return {
      ok: false as const,
      status: 401,
      error:
        result.expiredReason === "inactivity"
          ? "Session expired due to 5 minutes of inactivity. Please sign in again."
          : "Authentication required.",
    };
  }
  if (result.session.role !== "admin") {
    return {
      ok: false as const,
      status: 403,
      error: "Forbidden: Administrator role required.",
    };
  }
  return { ok: true as const, session: result.session };
}

export function deleteSessionByToken(rawToken: string | undefined) {
  if (!rawToken) return;
  const db = getDb();
  const tokenHash = hashSessionToken(rawToken);
  db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
}
