import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isValidBookingStatus, sanitizeText } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const q = sanitizeText(searchParams.get("q") || "", 80).toLowerCase();
  const status = searchParams.get("status") || "All";

  const where: string[] = ["1=1"];
  const params: string[] = [];

  if (status !== "All" && isValidBookingStatus(status)) {
    where.push("b.booking_status = ?");
    params.push(status);
  }

  if (q) {
    const like = `%${q}%`;
    where.push(
      "(LOWER(b.booking_code) LIKE ? OR LOWER(b.customer_name) LIKE ? OR LOWER(s.shop_name) LIKE ?)"
    );
    params.push(like, like, like);
  }

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT
        b.*, s.shop_name, s.category AS shop_category,
        COALESCE(srv.service_name, 'General Reservation') AS service_name,
        COALESCE(srv.price, 0) AS service_price
       FROM bookings b
       JOIN shops s ON s.shop_id = b.shop_id
       LEFT JOIN services srv ON srv.service_id = b.service_id
       WHERE ${where.join(" AND ")}
       ORDER BY b.booking_date DESC, b.booking_time DESC, b.created_at DESC`
    )
    .all(...params);

  return NextResponse.json({ bookings: rows });
}
