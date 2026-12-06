import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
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

  const db = getDb();
  const row = db
    .prepare(
      `SELECT booking_id, customer_reference, booking_status
       FROM bookings WHERE UPPER(booking_code) = ? LIMIT 1`
    )
    .get(cleanCode) as
    | {
        booking_id: string;
        customer_reference: string;
        booking_status: string;
      }
    | undefined;

  if (!row) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }

  const ref = session.userId || `session:${session.sessionId}`;
  if (session.role !== "admin" && row.customer_reference !== ref) {
    return NextResponse.json(
      { error: "You can only cancel bookings made in your current session." },
      { status: 403 }
    );
  }

  if (row.booking_status !== "Pending" && row.booking_status !== "Confirmed") {
    return NextResponse.json(
      { error: `Cannot cancel a booking that is already ${row.booking_status}.` },
      { status: 400 }
    );
  }

  db.prepare(
    `UPDATE bookings SET booking_status = 'Cancelled' WHERE booking_id = ?`
  ).run(row.booking_id);

  return NextResponse.json({ ok: true, booking_status: "Cancelled" });
}
