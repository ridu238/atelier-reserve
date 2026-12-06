import crypto from "node:crypto";
import { type OperatingHours } from "./constants";
import { getDb } from "./db";
import { isValidDateYMD, isValidTimeHM, sanitizeText } from "./validation";

export interface PublicShopSummary {
  shop_id: string;
  slug: string;
  shop_name: string;
  short_description: string;
  category: string;
  location: string;
  cover_image: string;
  rating: number;
  review_count: number;
  is_featured: boolean;
  booking_count: number;
  active_promotion: {
    promotion_id: string;
    title: string;
    discount: string;
    end_date: string;
  } | null;
  created_at: string;
}

export interface ShopService {
  service_id: string;
  shop_id: string;
  service_name: string;
  description: string;
  duration: number;
  price: number;
  is_active: boolean;
}

export interface ShopPromotion {
  promotion_id: string;
  shop_id: string;
  shop_name?: string;
  shop_slug?: string;
  shop_category?: string;
  title: string;
  description: string;
  discount: string;
  banner_image: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
}

export interface ShopDetails extends PublicShopSummary {
  description: string;
  contact_information: string;
  operating_hours: OperatingHours;
  gallery_images: string[];
  introduction_video: string;
  google_place_id: string;
  is_active: boolean;
  services: ShopService[];
  promotions: ShopPromotion[];
  performance: {
    average_rating: number;
    review_count: number;
    total_bookings: number;
    confirmed_or_completed: number;
    popularity_rank: number;
    total_active_shops: number;
  };
}

function todayYMD(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getPublicShops(filters?: {
  category?: string;
  q?: string;
  sort?: string;
}): PublicShopSummary[] {
  const db = getDb();
  const today = todayYMD();

  const where: string[] = ["s.is_active = 1"];
  const params: (string | number)[] = [];

  if (filters?.category && filters.category !== "All") {
    where.push("s.category = ?");
    params.push(filters.category);
  }

  if (filters?.q && filters.q.trim()) {
    const q = `%${filters.q.trim().toLowerCase()}%`;
    where.push(
      "(LOWER(s.shop_name) LIKE ? OR LOWER(s.short_description) LIKE ? OR LOWER(s.location) LIKE ? OR LOWER(s.category) LIKE ?)"
    );
    params.push(q, q, q, q);
  }

  let orderBy = "booking_count DESC, s.is_featured DESC, s.rating DESC";
  if (filters?.sort === "rating") {
    orderBy = "s.rating DESC, booking_count DESC";
  } else if (filters?.sort === "newest") {
    orderBy = "s.created_at DESC, s.shop_id DESC";
  }

  const rows = db
    .prepare(
      `SELECT
        s.shop_id, s.slug, s.shop_name, s.short_description, s.category, s.location,
        s.cover_image, s.rating, s.review_count, s.is_featured, s.created_at,
        COALESCE(bk.cnt, 0) AS booking_count
       FROM shops s
       LEFT JOIN (
         SELECT shop_id, COUNT(*) AS cnt
         FROM bookings
         WHERE booking_status IN ('Pending', 'Confirmed', 'Completed')
         GROUP BY shop_id
       ) bk ON bk.shop_id = s.shop_id
       WHERE ${where.join(" AND ")}
       ORDER BY ${orderBy}`
    )
    .all(...params) as Array<{
    shop_id: string;
    slug: string;
    shop_name: string;
    short_description: string;
    category: string;
    location: string;
    cover_image: string;
    rating: number;
    review_count: number;
    is_featured: number;
    created_at: string;
    booking_count: number;
  }>;

  const activePromos = db
    .prepare(
      `SELECT promotion_id, shop_id, title, discount, end_date
       FROM promotions
       WHERE is_active = 1 AND start_date <= ? AND end_date >= ?
       ORDER BY created_at DESC`
    )
    .all(today, today) as Array<{
    promotion_id: string;
    shop_id: string;
    title: string;
    discount: string;
    end_date: string;
  }>;

  const promoByShop = new Map<
    string,
    { promotion_id: string; title: string; discount: string; end_date: string }
  >();
  for (const p of activePromos) {
    if (!promoByShop.has(p.shop_id)) {
      promoByShop.set(p.shop_id, {
        promotion_id: p.promotion_id,
        title: p.title,
        discount: p.discount,
        end_date: p.end_date,
      });
    }
  }

  return rows.map((r) => ({
    shop_id: r.shop_id,
    slug: r.slug,
    shop_name: r.shop_name,
    short_description: r.short_description,
    category: r.category,
    location: r.location,
    cover_image: r.cover_image,
    rating: r.rating,
    review_count: r.review_count,
    is_featured: Boolean(r.is_featured),
    booking_count: r.booking_count,
    active_promotion: promoByShop.get(r.shop_id) ?? null,
    created_at: r.created_at,
  }));
}

export function getActivePromotions(): ShopPromotion[] {
  const db = getDb();
  const today = todayYMD();
  const rows = db
    .prepare(
      `SELECT
        p.promotion_id, p.shop_id, p.title, p.description, p.discount,
        p.banner_image, p.start_date, p.end_date, p.is_active,
        s.shop_name, s.slug AS shop_slug, s.category AS shop_category, s.cover_image
       FROM promotions p
       JOIN shops s ON s.shop_id = p.shop_id
       WHERE p.is_active = 1 AND s.is_active = 1 AND p.start_date <= ? AND p.end_date >= ?
       ORDER BY p.start_date DESC`
    )
    .all(today, today) as Array<{
    promotion_id: string;
    shop_id: string;
    title: string;
    description: string;
    discount: string;
    banner_image: string;
    start_date: string;
    end_date: string;
    is_active: number;
    shop_name: string;
    shop_slug: string;
    shop_category: string;
    cover_image: string;
  }>;

  return rows.map((r) => ({
    promotion_id: r.promotion_id,
    shop_id: r.shop_id,
    shop_name: r.shop_name,
    shop_slug: r.shop_slug,
    shop_category: r.shop_category,
    title: r.title,
    description: r.description,
    discount: r.discount,
    banner_image: r.banner_image || r.cover_image,
    start_date: r.start_date,
    end_date: r.end_date,
    is_active: Boolean(r.is_active),
  }));
}

export function getShopDetails(
  slugOrId: string,
  includeInactive = false
): ShopDetails | null {
  const db = getDb();
  const today = todayYMD();

  const row = db
    .prepare(
      `SELECT * FROM shops WHERE (slug = ? OR shop_id = ?) ${
        includeInactive ? "" : "AND is_active = 1"
      } LIMIT 1`
    )
    .get(slugOrId, slugOrId) as
    | {
        shop_id: string;
        slug: string;
        shop_name: string;
        short_description: string;
        description: string;
        category: string;
        location: string;
        contact_information: string;
        operating_hours: string;
        cover_image: string;
        gallery_images: string;
        introduction_video: string;
        google_place_id: string;
        rating: number;
        review_count: number;
        is_featured: number;
        is_active: number;
        created_at: string;
      }
    | undefined;

  if (!row) return null;

  const services = db
    .prepare(
      `SELECT service_id, shop_id, service_name, description, duration, price, is_active
       FROM services WHERE shop_id = ? AND is_active = 1 ORDER BY price ASC`
    )
    .all(row.shop_id) as Array<{
    service_id: string;
    shop_id: string;
    service_name: string;
    description: string;
    duration: number;
    price: number;
    is_active: number;
  }>;

  const promotions = db
    .prepare(
      `SELECT promotion_id, shop_id, title, description, discount, banner_image, start_date, end_date, is_active
       FROM promotions
       WHERE shop_id = ? AND is_active = 1 AND start_date <= ? AND end_date >= ?
       ORDER BY start_date DESC`
    )
    .all(row.shop_id, today, today) as Array<{
    promotion_id: string;
    shop_id: string;
    title: string;
    description: string;
    discount: string;
    banner_image: string;
    start_date: string;
    end_date: string;
    is_active: number;
  }>;

  const statsRow = db
    .prepare(
      `SELECT
        COUNT(*) AS total_bookings,
        SUM(CASE WHEN booking_status IN ('Confirmed', 'Completed') THEN 1 ELSE 0 END) AS confirmed_or_completed
       FROM bookings WHERE shop_id = ?`
    )
    .get(row.shop_id) as {
    total_bookings: number;
    confirmed_or_completed: number | null;
  };

  const rankRows = db
    .prepare(
      `SELECT s.shop_id, COUNT(b.booking_id) AS cnt
       FROM shops s
       LEFT JOIN bookings b ON b.shop_id = s.shop_id AND b.booking_status IN ('Pending', 'Confirmed', 'Completed')
       WHERE s.is_active = 1
       GROUP BY s.shop_id
       ORDER BY cnt DESC, s.rating DESC`
    )
    .all() as Array<{ shop_id: string; cnt: number }>;

  const rankIdx = rankRows.findIndex((r) => r.shop_id === row.shop_id);

  let parsedHours: OperatingHours;
  try {
    parsedHours = JSON.parse(row.operating_hours) as OperatingHours;
  } catch {
    parsedHours = {
      mon: { open: "09:00", close: "20:00", closed: false },
      tue: { open: "09:00", close: "20:00", closed: false },
      wed: { open: "09:00", close: "20:00", closed: false },
      thu: { open: "09:00", close: "20:00", closed: false },
      fri: { open: "09:00", close: "20:00", closed: false },
      sat: { open: "10:00", close: "20:00", closed: false },
      sun: { open: "10:00", close: "18:00", closed: false },
    };
  }

  let parsedGallery: string[] = [row.cover_image];
  try {
    const g = JSON.parse(row.gallery_images);
    if (Array.isArray(g) && g.length > 0) parsedGallery = g;
  } catch {
    // fallback
  }

  const activePromo = promotions[0] ?? null;

  return {
    shop_id: row.shop_id,
    slug: row.slug,
    shop_name: row.shop_name,
    short_description: row.short_description,
    description: row.description,
    category: row.category,
    location: row.location,
    contact_information: row.contact_information,
    operating_hours: parsedHours,
    cover_image: row.cover_image,
    gallery_images: parsedGallery,
    introduction_video: row.introduction_video,
    google_place_id: row.google_place_id,
    rating: row.rating,
    review_count: row.review_count,
    is_featured: Boolean(row.is_featured),
    is_active: Boolean(row.is_active),
    booking_count: statsRow.total_bookings || 0,
    active_promotion: activePromo
      ? {
          promotion_id: activePromo.promotion_id,
          title: activePromo.title,
          discount: activePromo.discount,
          end_date: activePromo.end_date,
        }
      : null,
    created_at: row.created_at,
    services: services.map((s) => ({
      ...s,
      is_active: Boolean(s.is_active),
    })),
    promotions: promotions.map((p) => ({
      ...p,
      banner_image: p.banner_image || row.cover_image,
      is_active: Boolean(p.is_active),
    })),
    performance: {
      average_rating: row.rating,
      review_count: row.review_count,
      total_bookings: statsRow.total_bookings || 0,
      confirmed_or_completed: statsRow.confirmed_or_completed || 0,
      popularity_rank: rankIdx >= 0 ? rankIdx + 1 : rankRows.length,
      total_active_shops: rankRows.length,
    },
  };
}

function getDayKey(dateYMD: string): keyof OperatingHours {
  const d = new Date(`${dateYMD}T12:00:00Z`);
  const keys: Array<keyof OperatingHours> = [
    "sun",
    "mon",
    "tue",
    "wed",
    "thu",
    "fri",
    "sat",
  ];
  return keys[d.getUTCDay()];
}

function toMinutes(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
}

function fromMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export interface SlotAvailability {
  time: string;
  available: boolean;
  reason?: "booked" | "blocked" | "past";
}

export function getShopSlotsForDate(
  shopId: string,
  dateYMD: string
): { closed: boolean; slots: SlotAvailability[]; dayLabel: string } {
  if (!isValidDateYMD(dateYMD)) {
    return { closed: true, slots: [], dayLabel: "" };
  }

  const db = getDb();
  const shopRow = db
    .prepare(
      `SELECT operating_hours, is_active FROM shops WHERE shop_id = ? OR slug = ? LIMIT 1`
    )
    .get(shopId, shopId) as
    | { operating_hours: string; is_active: number }
    | undefined;

  if (!shopRow || !shopRow.is_active) {
    return { closed: true, slots: [], dayLabel: "" };
  }

  const hours = JSON.parse(shopRow.operating_hours) as OperatingHours;
  const dayKey = getDayKey(dateYMD);
  const dayConfig = hours[dayKey];

  if (!dayConfig || dayConfig.closed) {
    return { closed: true, slots: [], dayLabel: dayKey };
  }

  const realShopRow = db
    .prepare(`SELECT shop_id FROM shops WHERE shop_id = ? OR slug = ? LIMIT 1`)
    .get(shopId, shopId) as { shop_id: string };
  const resolvedShopId = realShopRow.shop_id;

  const bookedRows = db
    .prepare(
      `SELECT booking_time FROM bookings
       WHERE shop_id = ? AND booking_date = ? AND booking_status IN ('Pending', 'Confirmed')`
    )
    .all(resolvedShopId, dateYMD) as Array<{ booking_time: string }>;
  const bookedSet = new Set(bookedRows.map((r) => r.booking_time));

  const blockedRows = db
    .prepare(
      `SELECT slot_time FROM blocked_slots WHERE shop_id = ? AND slot_date = ?`
    )
    .all(resolvedShopId, dateYMD) as Array<{ slot_time: string }>;
  const blockedSet = new Set(blockedRows.map((r) => r.slot_time));

  const openMin = toMinutes(dayConfig.open);
  const closeMin = toMinutes(dayConfig.close);

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const nowMin = now.getHours() * 60 + now.getMinutes();

  const slots: SlotAvailability[] = [];
  for (let t = openMin; t + 60 <= closeMin; t += 60) {
    const timeStr = fromMinutes(t);
    if (dateYMD < todayStr || (dateYMD === todayStr && t <= nowMin + 15)) {
      slots.push({ time: timeStr, available: false, reason: "past" });
    } else if (blockedSet.has(timeStr)) {
      slots.push({ time: timeStr, available: false, reason: "blocked" });
    } else if (bookedSet.has(timeStr)) {
      slots.push({ time: timeStr, available: false, reason: "booked" });
    } else {
      slots.push({ time: timeStr, available: true });
    }
  }

  return { closed: false, slots, dayLabel: dayKey };
}

export interface CreateBookingInput {
  shopId: string;
  serviceId?: string | null;
  bookingDate: string;
  bookingTime: string;
  customerName: string;
  customerContact?: string;
  customerReference: string;
  notes?: string;
}

export function createBookingAtomic(input: CreateBookingInput) {
  const db = getDb();

  if (!isValidDateYMD(input.bookingDate)) {
    throw new Error("VALIDATION:Invalid booking date format.");
  }
  if (!isValidTimeHM(input.bookingTime)) {
    throw new Error("VALIDATION:Invalid booking time format.");
  }
  const cleanName = sanitizeText(input.customerName, 80);
  if (cleanName.length < 2) {
    throw new Error("VALIDATION:Please enter a name or booking alias (at least 2 characters).");
  }
  const cleanContact = sanitizeText(input.customerContact || "", 120);
  const cleanNotes = sanitizeText(input.notes || "", 240);

  const today = todayYMD();
  if (input.bookingDate < today) {
    throw new Error("VALIDATION:Cannot book a date in the past.");
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    const shop = db
      .prepare(
        `SELECT shop_id, shop_name, slug, category, location, operating_hours, is_active
         FROM shops WHERE shop_id = ? OR slug = ? LIMIT 1`
      )
      .get(input.shopId, input.shopId) as
      | {
          shop_id: string;
          shop_name: string;
          slug: string;
          category: string;
          location: string;
          operating_hours: string;
          is_active: number;
        }
      | undefined;

    if (!shop || !shop.is_active) {
      throw new Error("NOT_FOUND:This business is currently unavailable for booking.");
    }

    // Validate weekday hours
    const hours = JSON.parse(shop.operating_hours) as OperatingHours;
    const dayKey = getDayKey(input.bookingDate);
    const dayHours = hours[dayKey];
    if (!dayHours || dayHours.closed) {
      throw new Error("CONFLICT:The venue is closed on the selected date.");
    }

    const reqMin = toMinutes(input.bookingTime);
    const openMin = toMinutes(dayHours.open);
    const closeMin = toMinutes(dayHours.close);
    if (reqMin < openMin || reqMin + 60 > closeMin) {
      throw new Error("CONFLICT:Selected time is outside operating hours.");
    }

    // Validate service if provided
    let serviceName = "General Reservation";
    let serviceDuration = 60;
    let servicePrice = 0;
    let resolvedServiceId: string | null = null;

    if (input.serviceId) {
      const srv = db
        .prepare(
          `SELECT service_id, service_name, duration, price FROM services
           WHERE service_id = ? AND shop_id = ? AND is_active = 1 LIMIT 1`
        )
        .get(input.serviceId, shop.shop_id) as
        | {
            service_id: string;
            service_name: string;
            duration: number;
            price: number;
          }
        | undefined;
      if (!srv) {
        throw new Error("VALIDATION:Selected service does not exist for this shop.");
      }
      resolvedServiceId = srv.service_id;
      serviceName = srv.service_name;
      serviceDuration = srv.duration;
      servicePrice = srv.price;
    }

    // Check blocked slot
    const blocked = db
      .prepare(
        `SELECT block_id FROM blocked_slots WHERE shop_id = ? AND slot_date = ? AND slot_time = ? LIMIT 1`
      )
      .get(shop.shop_id, input.bookingDate, input.bookingTime);
    if (blocked) {
      throw new Error("CONFLICT:This time slot has been reserved or blocked by the venue.");
    }

    // Check existing active booking (double-booking prevention)
    const existing = db
      .prepare(
        `SELECT booking_id FROM bookings
         WHERE shop_id = ? AND booking_date = ? AND booking_time = ?
           AND booking_status IN ('Pending', 'Confirmed')
         LIMIT 1`
      )
      .get(shop.shop_id, input.bookingDate, input.bookingTime);
    if (existing) {
      throw new Error(
        "CONFLICT:This time slot was just booked by another guest. Please select another time."
      );
    }

    // Check active promotion
    const promo = db
      .prepare(
        `SELECT title, discount FROM promotions
         WHERE shop_id = ? AND is_active = 1 AND start_date <= ? AND end_date >= ?
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(shop.shop_id, input.bookingDate, input.bookingDate) as
      | { title: string; discount: string }
      | undefined;

    const bookingId = crypto.randomUUID();
    const bookingCode = `AR-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const createdAt = new Date().toISOString();
    const promoLabel = promo ? `${promo.title} (${promo.discount})` : "";

    db.prepare(
      `INSERT INTO bookings (
        booking_id, booking_code, shop_id, service_id, customer_reference,
        customer_name, customer_contact, booking_date, booking_time,
        booking_status, promotion_applied, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?)`
    ).run(
      bookingId,
      bookingCode,
      shop.shop_id,
      resolvedServiceId,
      input.customerReference,
      cleanName,
      cleanContact,
      input.bookingDate,
      input.bookingTime,
      promoLabel,
      cleanNotes,
      createdAt
    );

    db.exec("COMMIT");

    return {
      booking_id: bookingId,
      booking_code: bookingCode,
      shop_id: shop.shop_id,
      shop_name: shop.shop_name,
      shop_slug: shop.slug,
      shop_category: shop.category,
      shop_location: shop.location,
      service_id: resolvedServiceId,
      service_name: serviceName,
      service_duration: serviceDuration,
      service_price: servicePrice,
      customer_name: cleanName,
      customer_contact: cleanContact,
      booking_date: input.bookingDate,
      booking_time: input.bookingTime,
      booking_status: "Pending" as const,
      promotion_applied: promoLabel,
      notes: cleanNotes,
      created_at: createdAt,
    };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
