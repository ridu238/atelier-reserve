import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isValidBookingStatus } from "@/lib/validation";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;

  try {
    const body = (await req.json()) as { status?: string };
    if (!isValidBookingStatus(body.status)) {
      return NextResponse.json(
        { error: "Invalid booking status." },
        { status: 400 }
      );
    }

    const db = getDb();
    const res = db
      .prepare(
        `UPDATE bookings SET booking_status = ? WHERE booking_id = ? OR booking_code = ?`
      )
      .run(body.status, id, id);

    if (res.changes === 0) {
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, status: body.status });
  } catch {
    return NextResponse.json(
      { error: "Failed to update booking status." },
      { status: 400 }
    );
  }
}
