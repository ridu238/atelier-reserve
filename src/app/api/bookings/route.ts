import { NextRequest, NextResponse } from "next/server";
import {
  createSessionRecord,
  getCurrentSession,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import { createBookingAtomic } from "@/lib/queries";
import { isValidContact, sanitizeText } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = sanitizeText(searchParams.get("code") || "", 32).toUpperCase();
  const db = getDb();
  const { session } = await getCurrentSession(false);

  if (code) {
    const row = db
      .prepare(
        `SELECT
          b.booking_id, b.booking_code, b.shop_id, b.service_id, b.customer_reference,
          b.customer_name, b.booking_date, b.booking_time,
          b.booking_status, b.promotion_applied, b.notes, b.created_at,
          s.shop_name, s.slug AS shop_slug, s.category AS shop_category, s.location AS shop_location,
          COALESCE(srv.service_name, 'General Reservation') AS service_name,
          COALESCE(srv.duration, 60) AS service_duration,
          COALESCE(srv.price, 0) AS service_price
         FROM bookings b
         JOIN shops s ON s.shop_id = b.shop_id
         LEFT JOIN services srv ON srv.service_id = b.service_id
         WHERE UPPER(b.booking_code) = ? LIMIT 1`
      )
      .get(code) as (Record<string, unknown> & { customer_reference: string }) | undefined;

    if (!row) {
      return NextResponse.json(
        { error: "No booking found with that reference ID." },
        { status: 404 }
      );
    }

    // Protect customer account privacy: registered customer bookings are isolated per account
    if (
      row.customer_reference.startsWith("user-cust-") &&
      session?.role !== "admin" &&
      session?.userId !== row.customer_reference
    ) {
      return NextResponse.json(
        { error: "This reservation belongs to a different customer account." },
        { status: 403 }
      );
    }

    const { customer_reference: _ref, ...safeBooking } = row;
    return NextResponse.json({ booking: safeBooking });
  }

  // Otherwise return bookings belonging to the currently signed-in account or guest session
  if (!session) {
    return NextResponse.json({ bookings: [] });
  }

  const ref = session.userId || `session:${session.sessionId}`;
  const rows = db
    .prepare(
      `SELECT
        b.booking_id, b.booking_code, b.shop_id, b.service_id,
        b.customer_name, b.booking_date, b.booking_time,
        b.booking_status, b.promotion_applied, b.notes, b.created_at,
        s.shop_name, s.slug AS shop_slug, s.category AS shop_category, s.location AS shop_location,
        COALESCE(srv.service_name, 'General Reservation') AS service_name,
        COALESCE(srv.duration, 60) AS service_duration,
        COALESCE(srv.price, 0) AS service_price
       FROM bookings b
       JOIN shops s ON s.shop_id = b.shop_id
       LEFT JOIN services srv ON srv.service_id = b.service_id
       WHERE b.customer_reference = ?
       ORDER BY b.created_at DESC LIMIT 20`
    )
    .all(ref);

  return NextResponse.json({ bookings: rows });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      shopId?: string;
      serviceId?: string | null;
      bookingDate?: string;
      bookingTime?: string;
      customerName?: string;
      customerContact?: string;
      notes?: string;
    };

    const contact = sanitizeText(body.customerContact || "", 120);
    if (contact && !isValidContact(contact)) {
      return NextResponse.json(
        { error: "Please provide a valid email address or phone number." },
        { status: 400 }
      );
    }

    const { session } = await getCurrentSession(true);
    let activeSession = session;
    let newCookieToken: string | null = null;

    if (!activeSession) {
      const alias = sanitizeText(body.customerName || "Guest", 50) || "Guest";
      const created = createSessionRecord({
        userId: null,
        role: "guest",
        displayName: alias,
      });
      activeSession = created.session;
      newCookieToken = created.rawToken;
    }

    const customerReference =
      activeSession.userId || `session:${activeSession.sessionId}`;

    const receipt = createBookingAtomic({
      shopId: sanitizeText(body.shopId || "", 80),
      serviceId: body.serviceId ? sanitizeText(body.serviceId, 80) : null,
      bookingDate: sanitizeText(body.bookingDate || "", 20),
      bookingTime: sanitizeText(body.bookingTime || "", 10),
      customerName: sanitizeText(body.customerName || "", 80),
      customerContact: contact,
      customerReference,
      notes: sanitizeText(body.notes || "", 240),
    });

    const res = NextResponse.json({ booking: receipt }, { status: 201 });
    if (newCookieToken) {
      res.cookies.set(SESSION_COOKIE_NAME, newCookieToken, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24,
      });
    }
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Booking failed.";
    if (msg.startsWith("VALIDATION:")) {
      return NextResponse.json(
        { error: msg.replace("VALIDATION:", "") },
        { status: 400 }
      );
    }
    if (msg.startsWith("NOT_FOUND:")) {
      return NextResponse.json(
        { error: msg.replace("NOT_FOUND:", "") },
        { status: 404 }
      );
    }
    if (msg.startsWith("CONFLICT:") || msg.includes("UNIQUE constraint")) {
      return NextResponse.json(
        {
          error: msg.startsWith("CONFLICT:")
            ? msg.replace("CONFLICT:", "")
            : "This time slot is already booked. Please choose another time.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Unable to process booking right now." },
      { status: 500 }
    );
  }
}
