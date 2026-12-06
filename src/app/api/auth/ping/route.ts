import { NextResponse } from "next/server";
import { getCurrentSession, SESSION_COOKIE_NAME } from "@/lib/auth";
import { INACTIVITY_TIMEOUT_MS } from "@/lib/constants";

export async function POST() {
  const { session, expiredReason } = await getCurrentSession(true);
  if (!session) {
    const res = NextResponse.json(
      {
        error:
          expiredReason === "inactivity"
            ? "Session expired after 5 minutes of inactivity."
            : "No active session.",
      },
      { status: 401 }
    );
    res.cookies.delete(SESSION_COOKIE_NAME);
    return res;
  }

  return NextResponse.json({
    ok: true,
    lastActivityAt: session.lastActivityAt,
    remainingMs: INACTIVITY_TIMEOUT_MS,
  });
}
