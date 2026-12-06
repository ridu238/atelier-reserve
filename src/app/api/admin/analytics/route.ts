import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET() {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);

  const shopCounts = db
    .prepare(
      `SELECT
        COUNT(*) AS total_shops,
        SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_shops
       FROM shops`
    )
    .get() as { total_shops: number; active_shops: number | null };

  const bookingCounts = db
    .prepare(
      `SELECT
        COUNT(*) AS total_bookings,
        SUM(CASE WHEN booking_status = 'Pending' THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN booking_status = 'Confirmed' THEN 1 ELSE 0 END) AS confirmed,
        SUM(CASE WHEN booking_status = 'Completed' THEN 1 ELSE 0 END) AS completed,
        SUM(CASE WHEN booking_status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelled,
        SUM(CASE WHEN booking_status = 'Rejected' THEN 1 ELSE 0 END) AS rejected
       FROM bookings`
    )
    .get() as {
    total_bookings: number;
    pending: number | null;
    confirmed: number | null;
    completed: number | null;
    cancelled: number | null;
    rejected: number | null;
  };

  const promoCounts = db
    .prepare(
      `SELECT
        COUNT(*) AS total_promotions,
        SUM(CASE WHEN is_active = 1 AND start_date <= ? AND end_date >= ? THEN 1 ELSE 0 END) AS active_promotions,
        SUM(CASE WHEN end_date < ? THEN 1 ELSE 0 END) AS expired_promotions
       FROM promotions`
    )
    .get(today, today, today) as {
    total_promotions: number;
    active_promotions: number | null;
    expired_promotions: number | null;
  };

  const popularShops = db
    .prepare(
      `SELECT
        s.shop_id, s.shop_name, s.category, s.rating, s.is_active,
        COUNT(b.booking_id) AS bookings
       FROM shops s
       LEFT JOIN bookings b ON b.shop_id = s.shop_id
       GROUP BY s.shop_id
       ORDER BY bookings DESC, s.rating DESC
       LIMIT 6`
    )
    .all() as Array<{
    shop_id: string;
    shop_name: string;
    category: string;
    rating: number;
    is_active: number;
    bookings: number;
  }>;

  // Booking trends by booking_date (last 7 days + next 4 days window)
  const trends = db
    .prepare(
      `SELECT booking_date AS date, COUNT(*) AS count
       FROM bookings
       GROUP BY booking_date
       ORDER BY booking_date ASC
       LIMIT 14`
    )
    .all() as Array<{ date: string; count: number }>;

  return NextResponse.json({
    summary: {
      totalShops: shopCounts.total_shops || 0,
      activeShops: shopCounts.active_shops || 0,
      totalBookings: bookingCounts.total_bookings || 0,
      activePromotions: promoCounts.active_promotions || 0,
      expiredPromotions: promoCounts.expired_promotions || 0,
      statusBreakdown: {
        Pending: bookingCounts.pending || 0,
        Confirmed: bookingCounts.confirmed || 0,
        Completed: bookingCounts.completed || 0,
        Cancelled: bookingCounts.cancelled || 0,
        Rejected: bookingCounts.rejected || 0,
      },
    },
    popularShops: popularShops.map((s) => ({
      ...s,
      is_active: Boolean(s.is_active),
    })),
    trends,
  });
}
