import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import { storeListAdminBookings } from "@/lib/store";
import { isValidBookingStatus, sanitizeText } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const q = sanitizeText(searchParams.get("q") || "", 80);
  const rawStatus = searchParams.get("status") || "All";
  const status =
    rawStatus !== "All" && isValidBookingStatus(rawStatus) ? rawStatus : "All";

  const bookings = await storeListAdminBookings({ q, status });
  return NextResponse.json({ bookings });
}
