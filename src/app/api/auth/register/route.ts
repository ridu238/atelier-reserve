import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  createSessionRecord,
  hashPassword,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { INACTIVITY_TIMEOUT_MS } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { sanitizeText } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      displayName?: string;
      email?: string;
      password?: string;
    };

    const displayName = sanitizeText(body.displayName || "", 60);
    const email = sanitizeText(body.email || "", 120).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";

    if (displayName.length < 2) {
      return NextResponse.json(
        { error: "Display name must be at least 2 characters." },
        { status: 400 }
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare(
        `SELECT user_id FROM users WHERE LOWER(authentication_reference) = ? LIMIT 1`
      )
      .get(email);

    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please sign in." },
        { status: 409 }
      );
    }

    const userId = `user-cust-${crypto.randomUUID().slice(0, 8)}`;
    const createdAt = new Date().toISOString();

    db.prepare(
      `INSERT INTO users (user_id, display_name, authentication_reference, password_hash, role, created_at)
       VALUES (?, ?, ?, ?, 'customer', ?)`
    ).run(userId, displayName, email, hashPassword(password), createdAt);

    const { rawToken, session } = createSessionRecord({
      userId,
      role: "customer",
      displayName,
    });

    const res = NextResponse.json(
      {
        authenticated: true,
        user: {
          userId,
          role: session.role,
          displayName: session.displayName,
          email,
          lastActivityAt: session.lastActivityAt,
          remainingMs: INACTIVITY_TIMEOUT_MS,
        },
      },
      { status: 201 }
    );

    res.cookies.set(SESSION_COOKIE_NAME, rawToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24,
    });

    return res;
  } catch {
    return NextResponse.json(
      { error: "Failed to register customer account." },
      { status: 400 }
    );
  }
}
