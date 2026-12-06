import crypto from "node:crypto";
import { cookies } from "next/headers";
import { INACTIVITY_TIMEOUT_MS } from "./constants";
import {
  storeCreateSession,
  storeDeleteSessionById,
  storeDeleteSessionByTokenHash,
  storeFindSessionByTokenHash,
  storeTouchSession,
} from "./store";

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

export async function createSessionRecord(params: {
  userId: string | null;
  role: "guest" | "customer" | "admin";
  displayName: string;
}): Promise<{ rawToken: string; session: SessionPayload }> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(rawToken);
  const sessionId = crypto.randomUUID();
  const now = Date.now();
  const expiresAt = now + 24 * 60 * 60 * 1000;

  await storeCreateSession({
    session_id: sessionId,
    user_id: params.userId,
    token_hash: tokenHash,
    role: params.role,
    display_name: params.displayName,
    last_activity_at: now,
    expires_at: expiresAt,
    created_at: now,
  });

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

export async function getSessionFromToken(
  rawToken: string | undefined,
  touchActivity = true
): Promise<{
  session: SessionPayload | null;
  expiredReason?: "inactivity" | "expired";
}> {
  if (!rawToken) return { session: null };
  const tokenHash = hashSessionToken(rawToken);
  const row = await storeFindSessionByTokenHash(tokenHash);
  if (!row) return { session: null };

  const now = Date.now();
  if (now > row.expires_at) {
    await storeDeleteSessionById(row.session_id);
    return { session: null, expiredReason: "expired" };
  }

  if (now - row.last_activity_at > INACTIVITY_TIMEOUT_MS) {
    await storeDeleteSessionById(row.session_id);
    return { session: null, expiredReason: "inactivity" };
  }

  let lastActivityAt = row.last_activity_at;
  if (touchActivity) {
    lastActivityAt = now;
    await storeTouchSession(row.session_id, now);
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

export async function deleteSessionByToken(rawToken: string | undefined) {
  if (!rawToken) return;
  const tokenHash = hashSessionToken(rawToken);
  await storeDeleteSessionByTokenHash(tokenHash);
}
