import { NextRequest, NextResponse } from "next/server";
import {
  createSessionRecord,
  deleteSessionByToken,
  getCurrentSession,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "@/lib/auth";
import { INACTIVITY_TIMEOUT_MS } from "@/lib/constants";
import { storeFindUserByEmail } from "@/lib/store";
import { sanitizeText } from "@/lib/validation";

export async function GET() {
  const { session, expiredReason } = await getCurrentSession(false);
  if (!session) {
    const res = NextResponse.json({
      authenticated: false,
      user: null,
      expiredReason: expiredReason ?? null,
    });
    if (expiredReason) {
      res.cookies.delete(SESSION_COOKIE_NAME);
    }
    return res;
  }

  const remainingMs = Math.max(
    0,
    INACTIVITY_TIMEOUT_MS - (Date.now() - session.lastActivityAt)
  );

  return NextResponse.json({
    authenticated: true,
    user: {
      userId: session.userId,
      role: session.role,
      displayName: session.displayName,
      lastActivityAt: session.lastActivityAt,
      remainingMs,
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      mode?: string;
      email?: string;
      password?: string;
      displayName?: string;
    };

    if (body.mode === "guest") {
      const alias = sanitizeText(body.displayName || "Guest", 50) || "Guest";
      const { rawToken, session } = await createSessionRecord({
        userId: null,
        role: "guest",
        displayName: alias,
      });

      const res = NextResponse.json({
        authenticated: true,
        user: {
          role: session.role,
          displayName: session.displayName,
          lastActivityAt: session.lastActivityAt,
          remainingMs: INACTIVITY_TIMEOUT_MS,
        },
      });
      res.cookies.set(SESSION_COOKIE_NAME, rawToken, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24,
      });
      return res;
    }

    const email = sanitizeText(body.email || "", 120).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const user = await storeFindUserByEmail(email);

    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json(
        { error: "Invalid credentials." },
        { status: 401 }
      );
    }

    const { rawToken, session } = await createSessionRecord({
      userId: user.user_id,
      role: user.role,
      displayName: user.display_name,
    });

    const res = NextResponse.json({
      authenticated: true,
      user: {
        userId: user.user_id,
        role: session.role,
        displayName: session.displayName,
        email,
        lastActivityAt: session.lastActivityAt,
        remainingMs: INACTIVITY_TIMEOUT_MS,
      },
    });
    res.cookies.set(SESSION_COOKIE_NAME, rawToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  await deleteSessionByToken(token);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}
