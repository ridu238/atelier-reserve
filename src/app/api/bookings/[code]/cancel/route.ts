import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { storeCancelBookingByCode } from "@/lib/store";
import { sanitizeText } from "@/lib/validation";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const cleanCode = sanitizeText(code, 32).toUpperCase();
  const { session } = await getCurrentSession(true);

  if (!session) {
    return NextResponse.json(
      { error: "Active session required to modify a booking." },
      { status: 401 }
    );
  }

  const result = await storeCancelBookingByCode(cleanCode, session);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ ok: true, booking_status: "Cancelled" });
}
