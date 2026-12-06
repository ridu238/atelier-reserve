import crypto from "node:crypto";
import { INACTIVITY_TIMEOUT_MS, DEFAULT_OPERATING_HOURS, type OperatingHours } from "./constants";
import { getDb } from "./db";
import { getFirestoreDb, isFirestoreConfigured } from "./firebase-admin";
import { buildSeedDataset } from "./seed-data";
import type {
  CreateBookingInput,
  PublicShopSummary,
  ShopDetails,
  ShopPromotion,
  ShopService,
  SlotAvailability,
} from "./queries";
import {
  isValidCategory,
  isValidDateYMD,
  isValidMediaUrl,
  isValidOperatingHours,
  isValidTimeHM,
  sanitizeSlug,
  sanitizeText,
} from "./validation";

function todayYMD(): string {
  return new Date().toISOString().slice(0, 10);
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

function hashSeedPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

const globalForSeed = globalThis as unknown as {
  __atelierFirestoreSeeded?: Promise<void>;
};

async function ensureFirestoreSeeded() {
  if (!isFirestoreConfigured()) return;
  if (globalForSeed.__atelierFirestoreSeeded) {
    return globalForSeed.__atelierFirestoreSeeded;
  }

  globalForSeed.__atelierFirestoreSeeded = (async () => {
    const fdb = getFirestoreDb();
    const metaRef = fdb.collection("_meta").doc("seed_v1");
    const metaSnap = await metaRef.get();
    if (metaSnap.exists) return;

    const batch = fdb.batch();
    const nowIso = new Date().toISOString();

    const adminEmail = (process.env.ADMIN_EMAIL || "admin@atelierreserve.com").toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || "AtelierAdmin!2026";
    const adminDisplay = process.env.ADMIN_DISPLAY_NAME || "Maison Director";

    batch.set(fdb.collection("users").doc("user-admin-01"), {
      user_id: "user-admin-01",
      display_name: adminDisplay,
      authentication_reference: adminEmail,
      password_hash: hashSeedPassword(adminPassword),
      role: "admin",
      created_at: nowIso,
    });

    const sampleCustomers = [
      {
        id: "user-cust-01",
        name: "Elena Vance",
        email: "elena@example.com",
        pw: process.env.DEMO_CUSTOMER_PASSWORD || "Customer!2026",
      },
      {
        id: "user-cust-02",
        name: "Marcus Tan",
        email: "marcus@example.com",
        pw: process.env.DEMO_CUSTOMER_PASSWORD || "Customer!2026",
      },
    ];

    for (const c of sampleCustomers) {
      batch.set(fdb.collection("users").doc(c.id), {
        user_id: c.id,
        display_name: c.name,
        authentication_reference: c.email,
        password_hash: hashSeedPassword(c.pw),
        role: "customer",
        created_at: nowIso,
      });
    }

    const { shops, seedBookings } = buildSeedDataset();

    for (const s of shops) {
      const avg = s.reviews.reduce((sum, r) => sum + r.rating, 0) / s.reviews.length;
      batch.set(fdb.collection("shops").doc(s.shop_id), {
        shop_id: s.shop_id,
        slug: s.slug,
        shop_name: s.shop_name,
        short_description: s.short_description,
        description: s.description,
        category: s.category,
        location: s.location,
        contact_information: s.contact_information,
        operating_hours: s.operating_hours,
        cover_image: s.cover_image,
        gallery_images: s.gallery_images,
        introduction_video: s.introduction_video,
        google_place_id: "",
        rating: Number(avg.toFixed(1)),
        review_count: s.reviews.length,
        is_featured: s.is_featured,
        is_active: true,
        created_at: s.created_at,
      });

      for (const srv of s.services) {
        batch.set(fdb.collection("services").doc(srv.service_id), {
          ...srv,
          shop_id: s.shop_id,
          is_active: true,
        });
      }

      for (const p of s.promotions) {
        batch.set(fdb.collection("promotions").doc(p.promotion_id), {
          ...p,
          shop_id: s.shop_id,
          is_active: true,
          created_at: nowIso,
        });
      }

      s.reviews.forEach((rev, idx) => {
        const revId = `rev-${s.shop_id}-${idx + 1}`;
        batch.set(fdb.collection("reviews").doc(revId), {
          review_id: revId,
          shop_id: s.shop_id,
          author_name: rev.author_name,
          rating: rev.rating,
          comment: rev.comment,
          review_date: rev.review_date,
          source: "google_places_demo",
        });
      });
    }

    seedBookings.forEach((b, i) => {
      const bkId = `bk-seed-${i + 1}`;
      batch.set(fdb.collection("bookings").doc(bkId), {
        booking_id: bkId,
        booking_code: b.code,
        shop_id: b.shop_id,
        service_id: b.service_id,
        customer_reference: `guest-seed-${i + 1}`,
        customer_name: b.name,
        customer_contact: b.contact,
        booking_date: b.date,
        booking_time: b.time,
        booking_status: b.status,
        promotion_applied: b.promo,
        notes: "Seeded reservation record",
        created_at: new Date(Date.now() - (14 - i) * 6 * 3600 * 1000).toISOString(),
      });

      if (b.status === "Pending" || b.status === "Confirmed") {
        const lockId = `${b.shop_id}_${b.date}_${b.time.replace(":", "-")}`;
        batch.set(fdb.collection("slot_locks").doc(lockId), {
          shop_id: b.shop_id,
          booking_date: b.date,
          booking_time: b.time,
          booking_id: bkId,
          active: true,
        });
      }
    });

    batch.set(metaRef, { seeded_at: nowIso });
    await batch.commit();
  })();

  return globalForSeed.__atelierFirestoreSeeded;
}

// ---------- AUTH & SESSIONS ----------

export interface UserRecord {
  user_id: string;
  display_name: string;
  authentication_reference: string;
  password_hash: string;
  role: "customer" | "admin";
}

export async function storeFindUserByEmail(email: string): Promise<UserRecord | null> {
  const cleanEmail = email.toLowerCase();
  if (!isFirestoreConfigured()) {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT user_id, display_name, authentication_reference, password_hash, role
         FROM users WHERE LOWER(authentication_reference) = ? LIMIT 1`
      )
      .get(cleanEmail) as UserRecord | undefined;
    return row ?? null;
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const snap = await fdb
    .collection("users")
    .where("authentication_reference", "==", cleanEmail)
    .limit(1)
    .get();
  if (snap.empty) return null;
  return snap.docs[0].data() as UserRecord;
}

export async function storeCreateCustomerUser(params: {
  displayName: string;
  email: string;
  passwordHash: string;
}): Promise<UserRecord> {
  const cleanEmail = params.email.toLowerCase();
  const userId = `user-cust-${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = new Date().toISOString();

  if (!isFirestoreConfigured()) {
    const db = getDb();
    const existing = db
      .prepare(`SELECT user_id FROM users WHERE LOWER(authentication_reference) = ? LIMIT 1`)
      .get(cleanEmail);
    if (existing) throw new Error("EMAIL_EXISTS");

    db.prepare(
      `INSERT INTO users (user_id, display_name, authentication_reference, password_hash, role, created_at)
       VALUES (?, ?, ?, ?, 'customer', ?)`
    ).run(userId, params.displayName, cleanEmail, params.passwordHash, createdAt);

    return {
      user_id: userId,
      display_name: params.displayName,
      authentication_reference: cleanEmail,
      password_hash: params.passwordHash,
      role: "customer",
    };
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const existing = await fdb
    .collection("users")
    .where("authentication_reference", "==", cleanEmail)
    .limit(1)
    .get();
  if (!existing.empty) throw new Error("EMAIL_EXISTS");

  const docData: UserRecord & { created_at: string } = {
    user_id: userId,
    display_name: params.displayName,
    authentication_reference: cleanEmail,
    password_hash: params.passwordHash,
    role: "customer",
    created_at: createdAt,
  };
  await fdb.collection("users").doc(userId).set(docData);
  return docData;
}

export interface StoredSession {
  session_id: string;
  user_id: string | null;
  token_hash: string;
  role: "guest" | "customer" | "admin";
  display_name: string;
  last_activity_at: number;
  expires_at: number;
  created_at: number;
}

export async function storeCreateSession(data: StoredSession): Promise<void> {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    db.prepare(
      `INSERT INTO sessions (session_id, user_id, token_hash, role, display_name, last_activity_at, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      data.session_id,
      data.user_id,
      data.token_hash,
      data.role,
      data.display_name,
      data.last_activity_at,
      data.expires_at,
      data.created_at
    );
    return;
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  await fdb.collection("sessions").doc(data.session_id).set(data);
}

export async function storeFindSessionByTokenHash(
  tokenHash: string
): Promise<StoredSession | null> {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT session_id, user_id, token_hash, role, display_name, last_activity_at, expires_at, created_at
         FROM sessions WHERE token_hash = ? LIMIT 1`
      )
      .get(tokenHash) as StoredSession | undefined;
    return row ?? null;
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const snap = await fdb
    .collection("sessions")
    .where("token_hash", "==", tokenHash)
    .limit(1)
    .get();
  if (snap.empty) return null;
  return snap.docs[0].data() as StoredSession;
}

export async function storeTouchSession(sessionId: string, now: number): Promise<void> {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    db.prepare(`UPDATE sessions SET last_activity_at = ? WHERE session_id = ?`).run(
      now,
      sessionId
    );
    return;
  }

  const fdb = getFirestoreDb();
  await fdb.collection("sessions").doc(sessionId).update({ last_activity_at: now });
}

export async function storeDeleteSessionById(sessionId: string): Promise<void> {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    db.prepare(`DELETE FROM sessions WHERE session_id = ?`).run(sessionId);
    return;
  }

  const fdb = getFirestoreDb();
  await fdb.collection("sessions").doc(sessionId).delete();
}

export async function storeDeleteSessionByTokenHash(tokenHash: string): Promise<void> {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
    return;
  }

  const fdb = getFirestoreDb();
  const snap = await fdb
    .collection("sessions")
    .where("token_hash", "==", tokenHash)
    .get();
  const batch = fdb.batch();
  snap.docs.forEach((d) => batch.delete(d.ref));
  if (!snap.empty) await batch.commit();
}

// ---------- HEALTH & CATALOG ----------

export async function storeHealthCheck() {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    const row = db.prepare("SELECT COUNT(*) AS shops FROM shops").get() as {
      shops: number;
    };
    return { status: "ok", backend: "sqlite", shops: row.shops };
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const snap = await fdb.collection("shops").get();
  return { status: "ok", backend: "firestore", shops: snap.size };
}

export async function storeGetPublicShops(filters?: {
  category?: string;
  q?: string;
  sort?: string;
}): Promise<PublicShopSummary[]> {
  if (!isFirestoreConfigured()) {
    const { getPublicShops } = await import("./queries");
    return getPublicShops(filters);
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const today = todayYMD();

  const [shopsSnap, promosSnap, bookingsSnap] = await Promise.all([
    fdb.collection("shops").where("is_active", "==", true).get(),
    fdb.collection("promotions").where("is_active", "==", true).get(),
    fdb.collection("bookings").get(),
  ]);

  const bookingCountByShop = new Map<string, number>();
  bookingsSnap.docs.forEach((d) => {
    const b = d.data() as { shop_id: string; booking_status: string };
    if (["Pending", "Confirmed", "Completed"].includes(b.booking_status)) {
      bookingCountByShop.set(b.shop_id, (bookingCountByShop.get(b.shop_id) ?? 0) + 1);
    }
  });

  const promoByShop = new Map<
    string,
    { promotion_id: string; title: string; discount: string; end_date: string }
  >();
  promosSnap.docs.forEach((d) => {
    const p = d.data() as {
      promotion_id: string;
      shop_id: string;
      title: string;
      discount: string;
      start_date: string;
      end_date: string;
    };
    if (p.start_date <= today && p.end_date >= today && !promoByShop.has(p.shop_id)) {
      promoByShop.set(p.shop_id, {
        promotion_id: p.promotion_id,
        title: p.title,
        discount: p.discount,
        end_date: p.end_date,
      });
    }
  });

  let list: PublicShopSummary[] = shopsSnap.docs.map((d) => {
    const s = d.data() as {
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
      created_at: string;
    };
    return {
      ...s,
      booking_count: bookingCountByShop.get(s.shop_id) ?? 0,
      active_promotion: promoByShop.get(s.shop_id) ?? null,
    };
  });

  if (filters?.category && filters.category !== "All") {
    list = list.filter((s) => s.category === filters.category);
  }
  if (filters?.q && filters.q.trim()) {
    const q = filters.q.trim().toLowerCase();
    list = list.filter(
      (s) =>
        s.shop_name.toLowerCase().includes(q) ||
        s.short_description.toLowerCase().includes(q) ||
        s.location.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
    );
  }

  if (filters?.sort === "rating") {
    list.sort((a, b) => b.rating - a.rating || b.booking_count - a.booking_count);
  } else if (filters?.sort === "newest") {
    list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  } else {
    list.sort(
      (a, b) =>
        b.booking_count - a.booking_count ||
        Number(b.is_featured) - Number(a.is_featured) ||
        b.rating - a.rating
    );
  }

  return list;
}

export async function storeGetActivePromotions(): Promise<ShopPromotion[]> {
  if (!isFirestoreConfigured()) {
    const { getActivePromotions } = await import("./queries");
    return getActivePromotions();
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const today = todayYMD();

  const [promosSnap, shopsSnap] = await Promise.all([
    fdb.collection("promotions").where("is_active", "==", true).get(),
    fdb.collection("shops").where("is_active", "==", true).get(),
  ]);

  const shopMap = new Map<
    string,
    { shop_name: string; slug: string; category: string; cover_image: string }
  >();
  shopsSnap.docs.forEach((d) => {
    const s = d.data() as {
      shop_id: string;
      shop_name: string;
      slug: string;
      category: string;
      cover_image: string;
    };
    shopMap.set(s.shop_id, s);
  });

  const promos: ShopPromotion[] = [];
  promosSnap.docs.forEach((d) => {
    const p = d.data() as {
      promotion_id: string;
      shop_id: string;
      title: string;
      description: string;
      discount: string;
      banner_image: string;
      start_date: string;
      end_date: string;
      is_active: boolean;
    };
    const shop = shopMap.get(p.shop_id);
    if (shop && p.start_date <= today && p.end_date >= today) {
      promos.push({
        ...p,
        shop_name: shop.shop_name,
        shop_slug: shop.slug,
        shop_category: shop.category,
        banner_image: p.banner_image || shop.cover_image,
      });
    }
  });

  return promos.sort((a, b) => b.start_date.localeCompare(a.start_date));
}

export async function storeGetShopDetails(
  slugOrId: string,
  includeInactive = false
): Promise<ShopDetails | null> {
  if (!isFirestoreConfigured()) {
    const { getShopDetails } = await import("./queries");
    return getShopDetails(slugOrId, includeInactive);
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const today = todayYMD();

  const shopsSnap = await fdb.collection("shops").get();
  const allShops = shopsSnap.docs.map(
    (d) =>
      d.data() as {
        shop_id: string;
        slug: string;
        shop_name: string;
        short_description: string;
        description: string;
        category: string;
        location: string;
        contact_information: string;
        operating_hours: OperatingHours;
        cover_image: string;
        gallery_images: string[];
        introduction_video: string;
        google_place_id: string;
        rating: number;
        review_count: number;
        is_featured: boolean;
        is_active: boolean;
        created_at: string;
      }
  );

  const shop = allShops.find(
    (s) =>
      (s.slug === slugOrId || s.shop_id === slugOrId) &&
      (includeInactive || s.is_active)
  );
  if (!shop) return null;

  const [servicesSnap, promosSnap, bookingsSnap] = await Promise.all([
    fdb.collection("services").where("shop_id", "==", shop.shop_id).get(),
    fdb.collection("promotions").where("shop_id", "==", shop.shop_id).get(),
    fdb.collection("bookings").get(),
  ]);

  const services = servicesSnap.docs
    .map((d) => d.data() as ShopService)
    .filter((s) => s.is_active)
    .sort((a, b) => a.price - b.price);

  const promotions = promosSnap.docs
    .map((d) => d.data() as ShopPromotion)
    .filter((p) => p.is_active && p.start_date <= today && p.end_date >= today)
    .map((p) => ({ ...p, banner_image: p.banner_image || shop.cover_image }))
    .sort((a, b) => b.start_date.localeCompare(a.start_date));

  const allBookings = bookingsSnap.docs.map(
    (d) => d.data() as { shop_id: string; booking_status: string }
  );

  const shopBookings = allBookings.filter((b) => b.shop_id === shop.shop_id);
  const confirmedOrCompleted = shopBookings.filter((b) =>
    ["Confirmed", "Completed"].includes(b.booking_status)
  ).length;

  const activeShops = allShops.filter((s) => s.is_active);
  const countsMap = new Map<string, number>();
  allBookings.forEach((b) => {
    if (["Pending", "Confirmed", "Completed"].includes(b.booking_status)) {
      countsMap.set(b.shop_id, (countsMap.get(b.shop_id) ?? 0) + 1);
    }
  });
  const ranked = [...activeShops].sort(
    (a, b) =>
      (countsMap.get(b.shop_id) ?? 0) - (countsMap.get(a.shop_id) ?? 0) ||
      b.rating - a.rating
  );
  const rankIdx = ranked.findIndex((s) => s.shop_id === shop.shop_id);

  const activePromo = promotions[0] ?? null;

  return {
    ...shop,
    gallery_images:
      shop.gallery_images?.length > 0 ? shop.gallery_images : [shop.cover_image],
    booking_count: shopBookings.length,
    active_promotion: activePromo
      ? {
          promotion_id: activePromo.promotion_id,
          title: activePromo.title,
          discount: activePromo.discount,
          end_date: activePromo.end_date,
        }
      : null,
    services,
    promotions,
    performance: {
      average_rating: shop.rating,
      review_count: shop.review_count,
      total_bookings: shopBookings.length,
      confirmed_or_completed: confirmedOrCompleted,
      popularity_rank: rankIdx >= 0 ? rankIdx + 1 : ranked.length,
      total_active_shops: ranked.length,
    },
  };
}

export async function storeGetShopReviews(slugOrId: string) {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    const shop = db
      .prepare(
        `SELECT shop_id, shop_name, google_place_id, rating, review_count
         FROM shops WHERE (shop_id = ? OR slug = ?) AND is_active = 1 LIMIT 1`
      )
      .get(slugOrId, slugOrId) as
      | {
          shop_id: string;
          shop_name: string;
          google_place_id: string;
          rating: number;
          review_count: number;
        }
      | undefined;
    if (!shop) return null;

    const reviews = db
      .prepare(
        `SELECT review_id, author_name, rating, comment, review_date, source
         FROM reviews WHERE shop_id = ? ORDER BY review_date DESC`
      )
      .all(shop.shop_id) as Array<{
      review_id: string;
      author_name: string;
      rating: number;
      comment: string;
      review_date: string;
      source: string;
    }>;

    return { shop, reviews };
  }

  const shop = await storeGetShopDetails(slugOrId, false);
  if (!shop) return null;

  const fdb = getFirestoreDb();
  const snap = await fdb
    .collection("reviews")
    .where("shop_id", "==", shop.shop_id)
    .get();
  const reviews = snap.docs
    .map(
      (d) =>
        d.data() as {
          review_id: string;
          author_name: string;
          rating: number;
          comment: string;
          review_date: string;
          source: string;
        }
    )
    .sort((a, b) => b.review_date.localeCompare(a.review_date));

  return {
    shop: {
      shop_id: shop.shop_id,
      shop_name: shop.shop_name,
      google_place_id: shop.google_place_id,
      rating: shop.rating,
      review_count: shop.review_count,
    },
    reviews,
  };
}

export async function storeGetShopSlotsForDate(
  shopId: string,
  dateYMD: string
): Promise<{ closed: boolean; slots: SlotAvailability[]; dayLabel: string }> {
  if (!isFirestoreConfigured()) {
    const { getShopSlotsForDate } = await import("./queries");
    return getShopSlotsForDate(shopId, dateYMD);
  }

  if (!isValidDateYMD(dateYMD)) {
    return { closed: true, slots: [], dayLabel: "" };
  }

  const shop = await storeGetShopDetails(shopId, false);
  if (!shop || !shop.is_active) {
    return { closed: true, slots: [], dayLabel: "" };
  }

  const dayKey = getDayKey(dateYMD);
  const dayConfig = shop.operating_hours[dayKey];
  if (!dayConfig || dayConfig.closed) {
    return { closed: true, slots: [], dayLabel: dayKey };
  }

  const fdb = getFirestoreDb();
  const [bookingsSnap, blockedSnap] = await Promise.all([
    fdb
      .collection("bookings")
      .where("shop_id", "==", shop.shop_id)
      .where("booking_date", "==", dateYMD)
      .get(),
    fdb
      .collection("blocked_slots")
      .where("shop_id", "==", shop.shop_id)
      .where("slot_date", "==", dateYMD)
      .get(),
  ]);

  const bookedSet = new Set<string>();
  bookingsSnap.docs.forEach((d) => {
    const b = d.data() as { booking_time: string; booking_status: string };
    if (b.booking_status === "Pending" || b.booking_status === "Confirmed") {
      bookedSet.add(b.booking_time);
    }
  });

  const blockedSet = new Set<string>();
  blockedSnap.docs.forEach((d) => {
    const blk = d.data() as { slot_time: string };
    blockedSet.add(blk.slot_time);
  });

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

// ---------- BOOKINGS (ATOMIC DOUBLE-BOOKING PREVENTION) ----------

export async function storeCreateBookingAtomic(input: CreateBookingInput) {
  if (!isFirestoreConfigured()) {
    const { createBookingAtomic } = await import("./queries");
    return createBookingAtomic(input);
  }

  if (!isValidDateYMD(input.bookingDate)) {
    throw new Error("VALIDATION:Invalid booking date format.");
  }
  if (!isValidTimeHM(input.bookingTime)) {
    throw new Error("VALIDATION:Invalid booking time format.");
  }
  const cleanName = sanitizeText(input.customerName, 80);
  if (cleanName.length < 2) {
    throw new Error(
      "VALIDATION:Please enter a name or booking alias (at least 2 characters)."
    );
  }
  const cleanContact = sanitizeText(input.customerContact || "", 120);
  const cleanNotes = sanitizeText(input.notes || "", 240);
  if (input.bookingDate < todayYMD()) {
    throw new Error("VALIDATION:Cannot book a date in the past.");
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();

  const shop = await storeGetShopDetails(input.shopId, false);
  if (!shop || !shop.is_active) {
    throw new Error("NOT_FOUND:This business is currently unavailable for booking.");
  }

  const dayKey = getDayKey(input.bookingDate);
  const dayHours = shop.operating_hours[dayKey];
  if (!dayHours || dayHours.closed) {
    throw new Error("CONFLICT:The venue is closed on the selected date.");
  }

  const reqMin = toMinutes(input.bookingTime);
  if (reqMin < toMinutes(dayHours.open) || reqMin + 60 > toMinutes(dayHours.close)) {
    throw new Error("CONFLICT:Selected time is outside operating hours.");
  }

  let serviceName = "General Reservation";
  let serviceDuration = 60;
  let servicePrice = 0;
  let resolvedServiceId: string | null = null;

  if (input.serviceId) {
    const srv = shop.services.find((s) => s.service_id === input.serviceId && s.is_active);
    if (!srv) {
      throw new Error("VALIDATION:Selected service does not exist for this shop.");
    }
    resolvedServiceId = srv.service_id;
    serviceName = srv.service_name;
    serviceDuration = srv.duration;
    servicePrice = srv.price;
  }

  const activePromo = shop.promotions.find(
    (p) => p.start_date <= input.bookingDate && p.end_date >= input.bookingDate
  );
  const promoLabel = activePromo
    ? `${activePromo.title} (${activePromo.discount})`
    : "";

  const bookingId = crypto.randomUUID();
  const bookingCode = `AR-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const createdAt = new Date().toISOString();

  const slotKey = `${shop.shop_id}_${input.bookingDate}_${input.bookingTime.replace(":", "-")}`;
  const lockRef = fdb.collection("slot_locks").doc(slotKey);
  const blockRef = fdb.collection("blocked_slots").doc(slotKey);
  const bookingRef = fdb.collection("bookings").doc(bookingId);

  await fdb.runTransaction(async (tx) => {
    const [lockSnap, blockSnap] = await Promise.all([
      tx.get(lockRef),
      tx.get(blockRef),
    ]);

    if (blockSnap.exists) {
      throw new Error(
        "CONFLICT:This time slot has been reserved or blocked by the venue."
      );
    }

    if (lockSnap.exists && (lockSnap.data() as { active?: boolean }).active) {
      throw new Error(
        "CONFLICT:This time slot was just booked by another guest. Please select another time."
      );
    }

    tx.set(lockRef, {
      shop_id: shop.shop_id,
      booking_date: input.bookingDate,
      booking_time: input.bookingTime,
      booking_id: bookingId,
      active: true,
    });

    tx.set(bookingRef, {
      booking_id: bookingId,
      booking_code: bookingCode,
      shop_id: shop.shop_id,
      service_id: resolvedServiceId,
      customer_reference: input.customerReference,
      customer_name: cleanName,
      customer_contact: cleanContact,
      booking_date: input.bookingDate,
      booking_time: input.bookingTime,
      booking_status: "Pending",
      promotion_applied: promoLabel,
      notes: cleanNotes,
      created_at: createdAt,
    });
  });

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
}

export async function storeFindBookingByCode(code: string) {
  const upper = code.toUpperCase();
  if (!isFirestoreConfigured()) {
    const db = getDb();
    return db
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
      .get(upper) as (Record<string, unknown> & { customer_reference: string }) | undefined;
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const snap = await fdb
    .collection("bookings")
    .where("booking_code", "==", upper)
    .limit(1)
    .get();
  if (snap.empty) return undefined;

  const b = snap.docs[0].data() as Record<string, unknown> & {
    shop_id: string;
    service_id: string | null;
    customer_reference: string;
  };
  const shopSnap = await fdb.collection("shops").doc(b.shop_id).get();
  const s = shopSnap.data() as {
    shop_name?: string;
    slug?: string;
    category?: string;
    location?: string;
  } | undefined;

  let srvName = "General Reservation";
  let srvDur = 60;
  let srvPrice = 0;
  if (b.service_id) {
    const srvSnap = await fdb.collection("services").doc(b.service_id).get();
    if (srvSnap.exists) {
      const srv = srvSnap.data() as {
        service_name: string;
        duration: number;
        price: number;
      };
      srvName = srv.service_name;
      srvDur = srv.duration;
      srvPrice = srv.price;
    }
  }

  return {
    ...b,
    shop_name: s?.shop_name ?? "Venue",
    shop_slug: s?.slug ?? "",
    shop_category: s?.category ?? "",
    shop_location: s?.location ?? "",
    service_name: srvName,
    service_duration: srvDur,
    service_price: srvPrice,
  };
}

export async function storeListBookingsForCustomer(customerRef: string) {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    return db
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
      .all(customerRef);
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const [bkSnap, shopsSnap, srvSnap] = await Promise.all([
    fdb.collection("bookings").where("customer_reference", "==", customerRef).get(),
    fdb.collection("shops").get(),
    fdb.collection("services").get(),
  ]);

  const shopMap = new Map(shopsSnap.docs.map((d) => [d.id, d.data()]));
  const srvMap = new Map(srvSnap.docs.map((d) => [d.id, d.data()]));

  return bkSnap.docs
    .map((d) => {
      const b = d.data() as Record<string, unknown> & {
        shop_id: string;
        service_id: string | null;
        created_at: string;
      };
      const s = shopMap.get(b.shop_id) as
        | { shop_name: string; slug: string; category: string; location: string }
        | undefined;
      const srv = b.service_id
        ? (srvMap.get(b.service_id) as
            | { service_name: string; duration: number; price: number }
            | undefined)
        : undefined;
      return {
        ...b,
        shop_name: s?.shop_name ?? "Venue",
        shop_slug: s?.slug ?? "",
        shop_category: s?.category ?? "",
        shop_location: s?.location ?? "",
        service_name: srv?.service_name ?? "General Reservation",
        service_duration: srv?.duration ?? 60,
        service_price: srv?.price ?? 0,
      };
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 20);
}

export async function storeCancelBookingByCode(
  code: string,
  session: { role: string; userId: string | null; sessionId: string }
) {
  const upper = code.toUpperCase();
  if (!isFirestoreConfigured()) {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT booking_id, customer_reference, booking_status
         FROM bookings WHERE UPPER(booking_code) = ? LIMIT 1`
      )
      .get(upper) as
      | {
          booking_id: string;
          customer_reference: string;
          booking_status: string;
        }
      | undefined;

    if (!row) return { error: "Booking not found.", status: 404 };
    const ref = session.userId || `session:${session.sessionId}`;
    if (session.role !== "admin" && row.customer_reference !== ref) {
      return { error: "You can only cancel bookings made in your current session.", status: 403 };
    }
    if (row.booking_status !== "Pending" && row.booking_status !== "Confirmed") {
      return { error: `Cannot cancel a booking that is already ${row.booking_status}.`, status: 400 };
    }
    db.prepare(`UPDATE bookings SET booking_status = 'Cancelled' WHERE booking_id = ?`).run(
      row.booking_id
    );
    return { ok: true };
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const snap = await fdb
    .collection("bookings")
    .where("booking_code", "==", upper)
    .limit(1)
    .get();
  if (snap.empty) return { error: "Booking not found.", status: 404 };

  const doc = snap.docs[0];
  const row = doc.data() as {
    booking_id: string;
    shop_id: string;
    booking_date: string;
    booking_time: string;
    customer_reference: string;
    booking_status: string;
  };

  const ref = session.userId || `session:${session.sessionId}`;
  if (session.role !== "admin" && row.customer_reference !== ref) {
    return { error: "You can only cancel bookings made in your current session.", status: 403 };
  }
  if (row.booking_status !== "Pending" && row.booking_status !== "Confirmed") {
    return { error: `Cannot cancel a booking that is already ${row.booking_status}.`, status: 400 };
  }

  const slotKey = `${row.shop_id}_${row.booking_date}_${row.booking_time.replace(":", "-")}`;
  const batch = fdb.batch();
  batch.update(doc.ref, { booking_status: "Cancelled" });
  batch.delete(fdb.collection("slot_locks").doc(slotKey));
  await batch.commit();
  return { ok: true };
}

// ---------- ADMIN OPERATIONS ----------

export async function storeGetAdminAnalytics() {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    const today = todayYMD();
    const shopCounts = db
      .prepare(
        `SELECT COUNT(*) AS total_shops, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_shops FROM shops`
      )
      .get() as { total_shops: number; active_shops: number | null };
    const bookingCounts = db
      .prepare(
        `SELECT COUNT(*) AS total_bookings,
          SUM(CASE WHEN booking_status = 'Pending' THEN 1 ELSE 0 END) AS pending,
          SUM(CASE WHEN booking_status = 'Confirmed' THEN 1 ELSE 0 END) AS confirmed,
          SUM(CASE WHEN booking_status = 'Completed' THEN 1 ELSE 0 END) AS completed,
          SUM(CASE WHEN booking_status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelled,
          SUM(CASE WHEN booking_status = 'Rejected' THEN 1 ELSE 0 END) AS rejected
         FROM bookings`
      )
      .get() as Record<string, number | null>;
    const promoCounts = db
      .prepare(
        `SELECT COUNT(*) AS total_promotions,
          SUM(CASE WHEN is_active = 1 AND start_date <= ? AND end_date >= ? THEN 1 ELSE 0 END) AS active_promotions,
          SUM(CASE WHEN end_date < ? THEN 1 ELSE 0 END) AS expired_promotions
         FROM promotions`
      )
      .get(today, today, today) as Record<string, number | null>;
    const popularShops = db
      .prepare(
        `SELECT s.shop_id, s.shop_name, s.category, s.rating, s.is_active, COUNT(b.booking_id) AS bookings
         FROM shops s LEFT JOIN bookings b ON b.shop_id = s.shop_id
         GROUP BY s.shop_id ORDER BY bookings DESC, s.rating DESC LIMIT 6`
      )
      .all() as Array<{
      shop_id: string;
      shop_name: string;
      category: string;
      rating: number;
      is_active: number;
      bookings: number;
    }>;
    const trends = db
      .prepare(
        `SELECT booking_date AS date, COUNT(*) AS count FROM bookings GROUP BY booking_date ORDER BY booking_date ASC LIMIT 14`
      )
      .all() as Array<{ date: string; count: number }>;

    return {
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
      popularShops: popularShops.map((s) => ({ ...s, is_active: Boolean(s.is_active) })),
      trends,
    };
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const today = todayYMD();
  const [shopsSnap, bookingsSnap, promosSnap] = await Promise.all([
    fdb.collection("shops").get(),
    fdb.collection("bookings").get(),
    fdb.collection("promotions").get(),
  ]);

  const shops = shopsSnap.docs.map((d) => d.data() as {
    shop_id: string;
    shop_name: string;
    category: string;
    rating: number;
    is_active: boolean;
  });
  const bookings = bookingsSnap.docs.map((d) => d.data() as {
    shop_id: string;
    booking_status: string;
    booking_date: string;
  });
  const promos = promosSnap.docs.map((d) => d.data() as {
    is_active: boolean;
    start_date: string;
    end_date: string;
  });

  const statusBreakdown: Record<string, number> = {
    Pending: 0,
    Confirmed: 0,
    Completed: 0,
    Cancelled: 0,
    Rejected: 0,
  };
  const bkByShop = new Map<string, number>();
  const bkByDate = new Map<string, number>();

  for (const b of bookings) {
    statusBreakdown[b.booking_status] = (statusBreakdown[b.booking_status] ?? 0) + 1;
    bkByShop.set(b.shop_id, (bkByShop.get(b.shop_id) ?? 0) + 1);
    bkByDate.set(b.booking_date, (bkByDate.get(b.booking_date) ?? 0) + 1);
  }

  const popularShops = shops
    .map((s) => ({
      ...s,
      bookings: bkByShop.get(s.shop_id) ?? 0,
    }))
    .sort((a, b) => b.bookings - a.bookings || b.rating - a.rating)
    .slice(0, 6);

  const trends = Array.from(bkByDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 14)
    .map(([date, count]) => ({ date, count }));

  return {
    summary: {
      totalShops: shops.length,
      activeShops: shops.filter((s) => s.is_active).length,
      totalBookings: bookings.length,
      activePromotions: promos.filter(
        (p) => p.is_active && p.start_date <= today && p.end_date >= today
      ).length,
      expiredPromotions: promos.filter((p) => p.end_date < today).length,
      statusBreakdown,
    },
    popularShops,
    trends,
  };
}

export async function storeListAdminShops() {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT s.*, (SELECT COUNT(*) FROM bookings b WHERE b.shop_id = s.shop_id) AS total_bookings
         FROM shops s ORDER BY s.created_at DESC`
      )
      .all() as Array<Record<string, unknown>>;
    const services = db.prepare(`SELECT * FROM services ORDER BY price ASC`).all() as Array<
      Record<string, unknown> & { shop_id: string; is_active: number }
    >;
    const byShop = new Map<string, typeof services>();
    for (const s of services) {
      const list = byShop.get(s.shop_id) ?? [];
      list.push(s);
      byShop.set(s.shop_id, list);
    }
    return rows.map((r) => ({
      ...r,
      operating_hours: JSON.parse(r.operating_hours as string),
      gallery_images: JSON.parse(r.gallery_images as string),
      is_featured: Boolean(r.is_featured),
      is_active: Boolean(r.is_active),
      services: (byShop.get(r.shop_id as string) ?? []).map((srv) => ({
        ...srv,
        is_active: Boolean(srv.is_active),
      })),
    }));
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const [shopsSnap, srvSnap, bkSnap] = await Promise.all([
    fdb.collection("shops").get(),
    fdb.collection("services").get(),
    fdb.collection("bookings").get(),
  ]);

  const bkCounts = new Map<string, number>();
  bkSnap.docs.forEach((d) => {
    const b = d.data() as { shop_id: string };
    bkCounts.set(b.shop_id, (bkCounts.get(b.shop_id) ?? 0) + 1);
  });

  const srvByShop = new Map<string, ShopService[]>();
  srvSnap.docs.forEach((d) => {
    const srv = d.data() as ShopService;
    const list = srvByShop.get(srv.shop_id) ?? [];
    list.push(srv);
    srvByShop.set(srv.shop_id, list);
  });

  return shopsSnap.docs
    .map((d) => {
      const s = d.data() as Record<string, unknown> & {
        shop_id: string;
        created_at: string;
      };
      return {
        ...s,
        total_bookings: bkCounts.get(s.shop_id) ?? 0,
        services: (srvByShop.get(s.shop_id) ?? []).sort((a, b) => a.price - b.price),
      };
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function storeCreateAdminShop(body: {
  shop_name?: string;
  short_description?: string;
  description?: string;
  category?: string;
  location?: string;
  contact_information?: string;
  operating_hours?: unknown;
  cover_image?: string;
  gallery_images?: string[];
  introduction_video?: string;
  google_place_id?: string;
  is_featured?: boolean;
  is_active?: boolean;
  services?: Array<{
    service_name: string;
    description: string;
    duration: number;
    price: number;
  }>;
}) {
  const shopName = sanitizeText(body.shop_name, 100);
  const shortDesc = sanitizeText(body.short_description, 180);
  const description = sanitizeText(body.description || shortDesc, 1500);
  const location = sanitizeText(body.location, 120);
  const contact = sanitizeText(body.contact_information, 160);
  const category = body.category;

  if (!shopName || shopName.length < 2) {
    throw new Error("VALIDATION:Shop name is required.");
  }
  if (!isValidCategory(category)) {
    throw new Error("VALIDATION:Please select a valid category.");
  }
  if (!location) {
    throw new Error("VALIDATION:General location is required.");
  }

  const coverImage = isValidMediaUrl(body.cover_image)
    ? body.cover_image!.trim()
    : "/images/shops/hero-atelier.jpg";
  const gallery = Array.isArray(body.gallery_images)
    ? body.gallery_images.filter((u) => isValidMediaUrl(u))
    : [coverImage];
  if (gallery.length === 0) gallery.push(coverImage);

  const introVideo =
    body.introduction_video && isValidMediaUrl(body.introduction_video)
      ? body.introduction_video.trim()
      : "";
  const hours = isValidOperatingHours(body.operating_hours)
    ? body.operating_hours
    : DEFAULT_OPERATING_HOURS;

  const shopId = `shop-${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = new Date().toISOString();

  if (!isFirestoreConfigured()) {
    const db = getDb();
    let baseSlug = sanitizeSlug(shopName) || shopId;
    const conflict = db.prepare(`SELECT shop_id FROM shops WHERE slug = ? LIMIT 1`).get(baseSlug);
    if (conflict) baseSlug = `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`;

    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        `INSERT INTO shops (
          shop_id, slug, shop_name, short_description, description, category, location,
          contact_information, operating_hours, cover_image, gallery_images,
          introduction_video, google_place_id, rating, review_count, is_featured, is_active, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 5.0, 0, ?, ?, ?)`
      ).run(
        shopId,
        baseSlug,
        shopName,
        shortDesc || description.slice(0, 140),
        description,
        category,
        location,
        contact || "Concierge desk on request",
        JSON.stringify(hours),
        coverImage,
        JSON.stringify(gallery),
        introVideo,
        sanitizeText(body.google_place_id || "", 120),
        body.is_featured ? 1 : 0,
        body.is_active === false ? 0 : 1,
        createdAt
      );

      if (Array.isArray(body.services)) {
        const insertSrv = db.prepare(
          `INSERT INTO services (service_id, shop_id, service_name, description, duration, price, is_active)
           VALUES (?, ?, ?, ?, ?, ?, 1)`
        );
        for (const srv of body.services) {
          const sName = sanitizeText(srv.service_name, 100);
          if (!sName) continue;
          insertSrv.run(
            `srv-${crypto.randomUUID().slice(0, 8)}`,
            shopId,
            sName,
            sanitizeText(srv.description || "", 300),
            Math.max(15, Math.min(480, Number(srv.duration) || 60)),
            Math.max(0, Number(srv.price) || 0)
          );
        }
      }
      db.exec("COMMIT");
      return { shop_id: shopId, slug: baseSlug };
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  let baseSlug = sanitizeSlug(shopName) || shopId;
  const slugCheck = await fdb.collection("shops").where("slug", "==", baseSlug).limit(1).get();
  if (!slugCheck.empty) baseSlug = `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`;

  const batch = fdb.batch();
  batch.set(fdb.collection("shops").doc(shopId), {
    shop_id: shopId,
    slug: baseSlug,
    shop_name: shopName,
    short_description: shortDesc || description.slice(0, 140),
    description,
    category,
    location,
    contact_information: contact || "Concierge desk on request",
    operating_hours: hours,
    cover_image: coverImage,
    gallery_images: gallery,
    introduction_video: introVideo,
    google_place_id: sanitizeText(body.google_place_id || "", 120),
    rating: 5.0,
    review_count: 0,
    is_featured: Boolean(body.is_featured),
    is_active: body.is_active !== false,
    created_at: createdAt,
  });

  if (Array.isArray(body.services)) {
    for (const srv of body.services) {
      const sName = sanitizeText(srv.service_name, 100);
      if (!sName) continue;
      const srvId = `srv-${crypto.randomUUID().slice(0, 8)}`;
      batch.set(fdb.collection("services").doc(srvId), {
        service_id: srvId,
        shop_id: shopId,
        service_name: sName,
        description: sanitizeText(srv.description || "", 300),
        duration: Math.max(15, Math.min(480, Number(srv.duration) || 60)),
        price: Math.max(0, Number(srv.price) || 0),
        is_active: true,
      });
    }
  }
  await batch.commit();
  return { shop_id: shopId, slug: baseSlug };
}

export async function storeUpdateAdminShop(
  id: string,
  body: Record<string, unknown>
) {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    const existing = db.prepare(`SELECT * FROM shops WHERE shop_id = ? LIMIT 1`).get(id) as
      | Record<string, string | number>
      | undefined;
    if (!existing) return { error: "Shop not found.", status: 404 };

    const newSrv = body.new_service as
      | { service_name: string; description: string; duration: number; price: number }
      | undefined;
    if (newSrv) {
      const sName = sanitizeText(newSrv.service_name, 100);
      if (!sName) return { error: "Service name is required.", status: 400 };
      db.prepare(
        `INSERT INTO services (service_id, shop_id, service_name, description, duration, price, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`
      ).run(
        `srv-${crypto.randomUUID().slice(0, 8)}`,
        id,
        sName,
        sanitizeText(newSrv.description || "", 300),
        Math.max(15, Math.min(480, Number(newSrv.duration) || 60)),
        Math.max(0, Number(newSrv.price) || 0)
      );
      return { ok: true };
    }

    if (typeof body.delete_service_id === "string") {
      db.prepare(`DELETE FROM services WHERE service_id = ? AND shop_id = ?`).run(
        body.delete_service_id,
        id
      );
      return { ok: true };
    }

    db.prepare(
      `UPDATE shops SET
        shop_name = ?, short_description = ?, description = ?, category = ?,
        location = ?, contact_information = ?, operating_hours = ?,
        cover_image = ?, gallery_images = ?, introduction_video = ?,
        google_place_id = ?, is_featured = ?, is_active = ?
       WHERE shop_id = ?`
    ).run(
      body.shop_name !== undefined
        ? sanitizeText(body.shop_name, 100)
        : existing.shop_name,
      body.short_description !== undefined
        ? sanitizeText(body.short_description, 180)
        : existing.short_description,
      body.description !== undefined
        ? sanitizeText(body.description, 1500)
        : existing.description,
      body.category !== undefined && isValidCategory(body.category)
        ? body.category
        : existing.category,
      body.location !== undefined
        ? sanitizeText(body.location, 120)
        : existing.location,
      body.contact_information !== undefined
        ? sanitizeText(body.contact_information, 160)
        : existing.contact_information,
      body.operating_hours !== undefined && isValidOperatingHours(body.operating_hours)
        ? JSON.stringify(body.operating_hours)
        : existing.operating_hours,
      body.cover_image !== undefined && isValidMediaUrl(body.cover_image)
        ? (body.cover_image as string).trim()
        : existing.cover_image,
      Array.isArray(body.gallery_images)
        ? JSON.stringify(body.gallery_images.filter((u) => isValidMediaUrl(u)))
        : existing.gallery_images,
      body.introduction_video !== undefined
        ? isValidMediaUrl(body.introduction_video)
          ? (body.introduction_video as string).trim()
          : ""
        : existing.introduction_video,
      body.google_place_id !== undefined
        ? sanitizeText(body.google_place_id, 120)
        : existing.google_place_id,
      body.is_featured !== undefined
        ? body.is_featured
          ? 1
          : 0
        : existing.is_featured,
      body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active,
      id
    );
    return { ok: true };
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const ref = fdb.collection("shops").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return { error: "Shop not found.", status: 404 };

  const newSrv = body.new_service as
    | { service_name: string; description: string; duration: number; price: number }
    | undefined;
  if (newSrv) {
    const sName = sanitizeText(newSrv.service_name, 100);
    if (!sName) return { error: "Service name is required.", status: 400 };
    const srvId = `srv-${crypto.randomUUID().slice(0, 8)}`;
    await fdb.collection("services").doc(srvId).set({
      service_id: srvId,
      shop_id: id,
      service_name: sName,
      description: sanitizeText(newSrv.description || "", 300),
      duration: Math.max(15, Math.min(480, Number(newSrv.duration) || 60)),
      price: Math.max(0, Number(newSrv.price) || 0),
      is_active: true,
    });
    return { ok: true };
  }

  if (typeof body.delete_service_id === "string") {
    await fdb.collection("services").doc(body.delete_service_id).delete();
    return { ok: true };
  }

  const updateData: Record<string, unknown> = {};
  if (body.shop_name !== undefined) updateData.shop_name = sanitizeText(body.shop_name, 100);
  if (body.short_description !== undefined)
    updateData.short_description = sanitizeText(body.short_description, 180);
  if (body.description !== undefined)
    updateData.description = sanitizeText(body.description, 1500);
  if (body.category !== undefined && isValidCategory(body.category))
    updateData.category = body.category;
  if (body.location !== undefined) updateData.location = sanitizeText(body.location, 120);
  if (body.contact_information !== undefined)
    updateData.contact_information = sanitizeText(body.contact_information, 160);
  if (body.operating_hours !== undefined && isValidOperatingHours(body.operating_hours))
    updateData.operating_hours = body.operating_hours;
  if (body.cover_image !== undefined && isValidMediaUrl(body.cover_image))
    updateData.cover_image = (body.cover_image as string).trim();
  if (Array.isArray(body.gallery_images))
    updateData.gallery_images = body.gallery_images.filter((u) => isValidMediaUrl(u));
  if (body.introduction_video !== undefined)
    updateData.introduction_video = isValidMediaUrl(body.introduction_video)
      ? (body.introduction_video as string).trim()
      : "";
  if (body.google_place_id !== undefined)
    updateData.google_place_id = sanitizeText(body.google_place_id, 120);
  if (body.is_featured !== undefined) updateData.is_featured = Boolean(body.is_featured);
  if (body.is_active !== undefined) updateData.is_active = Boolean(body.is_active);

  await ref.update(updateData);
  return { ok: true };
}

export async function storeDeleteAdminShop(id: string) {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    const res = db.prepare(`DELETE FROM shops WHERE shop_id = ?`).run(id);
    return res.changes > 0;
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const ref = fdb.collection("shops").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return false;

  const batch = fdb.batch();
  batch.delete(ref);
  for (const col of ["services", "promotions", "reviews", "bookings", "blocked_slots"]) {
    const related = await fdb.collection(col).where("shop_id", "==", id).get();
    related.docs.forEach((d) => batch.delete(d.ref));
  }
  await batch.commit();
  return true;
}

export async function storeListAdminPromotions() {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT p.*, s.shop_name FROM promotions p JOIN shops s ON s.shop_id = p.shop_id ORDER BY p.end_date DESC`
      )
      .all() as Array<Record<string, unknown> & { end_date: string; is_active: number }>;
    const today = todayYMD();
    return rows.map((r) => ({
      ...r,
      is_active: Boolean(r.is_active),
      is_expired: r.end_date < today,
    }));
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const today = todayYMD();
  const [promosSnap, shopsSnap] = await Promise.all([
    fdb.collection("promotions").get(),
    fdb.collection("shops").get(),
  ]);
  const shopMap = new Map(
    shopsSnap.docs.map((d) => [d.id, (d.data() as { shop_name: string }).shop_name])
  );

  return promosSnap.docs
    .map((d) => {
      const p = d.data() as Record<string, unknown> & {
        shop_id: string;
        end_date: string;
        is_active: boolean;
      };
      return {
        ...p,
        shop_name: shopMap.get(p.shop_id) ?? "Venue",
        is_expired: p.end_date < today,
      };
    })
    .sort((a, b) => b.end_date.localeCompare(a.end_date));
}

export async function storeCreateAdminPromotion(body: {
  shop_id?: string;
  title?: string;
  description?: string;
  discount?: string;
  banner_image?: string;
  start_date?: string;
  end_date?: string;
}) {
  const shopId = sanitizeText(body.shop_id, 60);
  const title = sanitizeText(body.title, 120);
  const description = sanitizeText(body.description || "", 400);
  const discount = sanitizeText(body.discount, 40);
  const startDate = body.start_date;
  const endDate = body.end_date;

  if (!shopId || !title || !discount) {
    return { error: "Shop, promotion title, and discount badge are required.", status: 400 };
  }
  if (!isValidDateYMD(startDate) || !isValidDateYMD(endDate) || endDate < startDate) {
    return { error: "Please provide valid start and end dates (end >= start).", status: 400 };
  }

  const promoId = `promo-${crypto.randomUUID().slice(0, 8)}`;

  if (!isFirestoreConfigured()) {
    const db = getDb();
    const shop = db
      .prepare(`SELECT shop_id, cover_image FROM shops WHERE shop_id = ? LIMIT 1`)
      .get(shopId) as { shop_id: string; cover_image: string } | undefined;
    if (!shop) return { error: "Selected shop not found.", status: 404 };

    const bannerImage = isValidMediaUrl(body.banner_image)
      ? body.banner_image!.trim()
      : shop.cover_image;
    db.prepare(
      `INSERT INTO promotions (
        promotion_id, shop_id, title, description, discount, banner_image,
        start_date, end_date, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(
      promoId,
      shopId,
      title,
      description,
      discount,
      bannerImage,
      startDate,
      endDate,
      new Date().toISOString()
    );
    return { ok: true, promotion_id: promoId };
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const shopSnap = await fdb.collection("shops").doc(shopId).get();
  if (!shopSnap.exists) return { error: "Selected shop not found.", status: 404 };

  const cover = (shopSnap.data() as { cover_image: string }).cover_image;
  const bannerImage = isValidMediaUrl(body.banner_image)
    ? body.banner_image!.trim()
    : cover;

  await fdb.collection("promotions").doc(promoId).set({
    promotion_id: promoId,
    shop_id: shopId,
    title,
    description,
    discount,
    banner_image: bannerImage,
    start_date: startDate,
    end_date: endDate,
    is_active: true,
    created_at: new Date().toISOString(),
  });
  return { ok: true, promotion_id: promoId };
}

export async function storeUpdateAdminPromotion(
  id: string,
  body: {
    title?: string;
    description?: string;
    discount?: string;
    banner_image?: string;
    start_date?: string;
    end_date?: string;
    is_active?: boolean;
  }
) {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    const existing = db
      .prepare(`SELECT * FROM promotions WHERE promotion_id = ? LIMIT 1`)
      .get(id) as Record<string, string | number> | undefined;
    if (!existing) return { error: "Promotion not found.", status: 404 };

    const startDate =
      body.start_date !== undefined && isValidDateYMD(body.start_date)
        ? body.start_date
        : (existing.start_date as string);
    const endDate =
      body.end_date !== undefined && isValidDateYMD(body.end_date)
        ? body.end_date
        : (existing.end_date as string);
    if (endDate < startDate) {
      return { error: "End date must be on or after start date.", status: 400 };
    }

    db.prepare(
      `UPDATE promotions SET title = ?, description = ?, discount = ?, banner_image = ?, start_date = ?, end_date = ?, is_active = ? WHERE promotion_id = ?`
    ).run(
      body.title !== undefined ? sanitizeText(body.title, 120) : existing.title,
      body.description !== undefined
        ? sanitizeText(body.description, 400)
        : existing.description,
      body.discount !== undefined
        ? sanitizeText(body.discount, 40)
        : existing.discount,
      body.banner_image !== undefined && isValidMediaUrl(body.banner_image)
        ? body.banner_image.trim()
        : existing.banner_image,
      startDate,
      endDate,
      body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active,
      id
    );
    return { ok: true };
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const ref = fdb.collection("promotions").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return { error: "Promotion not found.", status: 404 };

  const existing = snap.data() as { start_date: string; end_date: string };
  const startDate =
    body.start_date !== undefined && isValidDateYMD(body.start_date)
      ? body.start_date
      : existing.start_date;
  const endDate =
    body.end_date !== undefined && isValidDateYMD(body.end_date)
      ? body.end_date
      : existing.end_date;
  if (endDate < startDate) {
    return { error: "End date must be on or after start date.", status: 400 };
  }

  const updateData: Record<string, unknown> = {
    start_date: startDate,
    end_date: endDate,
  };
  if (body.title !== undefined) updateData.title = sanitizeText(body.title, 120);
  if (body.description !== undefined)
    updateData.description = sanitizeText(body.description, 400);
  if (body.discount !== undefined) updateData.discount = sanitizeText(body.discount, 40);
  if (body.banner_image !== undefined && isValidMediaUrl(body.banner_image))
    updateData.banner_image = body.banner_image.trim();
  if (body.is_active !== undefined) updateData.is_active = Boolean(body.is_active);

  await ref.update(updateData);
  return { ok: true };
}

export async function storeDeleteAdminPromotion(id: string) {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    const res = db.prepare(`DELETE FROM promotions WHERE promotion_id = ?`).run(id);
    return res.changes > 0;
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const ref = fdb.collection("promotions").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return false;
  await ref.delete();
  return true;
}

export async function storePurgeExpiredPromotions() {
  const today = todayYMD();
  if (!isFirestoreConfigured()) {
    const db = getDb();
    const res = db.prepare(`DELETE FROM promotions WHERE end_date < ?`).run(today);
    return res.changes;
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const snap = await fdb.collection("promotions").where("end_date", "<", today).get();
  const batch = fdb.batch();
  snap.docs.forEach((d) => batch.delete(d.ref));
  if (!snap.empty) await batch.commit();
  return snap.size;
}

export async function storeListAdminBookings(filters: {
  q?: string;
  status?: string;
}) {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    const where: string[] = ["1=1"];
    const params: string[] = [];
    if (filters.status && filters.status !== "All") {
      where.push("b.booking_status = ?");
      params.push(filters.status);
    }
    if (filters.q) {
      const like = `%${filters.q.toLowerCase()}%`;
      where.push(
        "(LOWER(b.booking_code) LIKE ? OR LOWER(b.customer_name) LIKE ? OR LOWER(s.shop_name) LIKE ?)"
      );
      params.push(like, like, like);
    }
    return db
      .prepare(
        `SELECT b.*, s.shop_name, s.category AS shop_category,
          COALESCE(srv.service_name, 'General Reservation') AS service_name,
          COALESCE(srv.price, 0) AS service_price
         FROM bookings b
         JOIN shops s ON s.shop_id = b.shop_id
         LEFT JOIN services srv ON srv.service_id = b.service_id
         WHERE ${where.join(" AND ")}
         ORDER BY b.booking_date DESC, b.booking_time DESC, b.created_at DESC`
      )
      .all(...params);
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const [bkSnap, shopsSnap, srvSnap] = await Promise.all([
    fdb.collection("bookings").get(),
    fdb.collection("shops").get(),
    fdb.collection("services").get(),
  ]);
  const shopMap = new Map(shopsSnap.docs.map((d) => [d.id, d.data()]));
  const srvMap = new Map(srvSnap.docs.map((d) => [d.id, d.data()]));

  let list = bkSnap.docs.map((d) => {
    const b = d.data() as Record<string, unknown> & {
      shop_id: string;
      service_id: string | null;
      booking_code: string;
      customer_name: string;
      booking_date: string;
      booking_time: string;
      booking_status: string;
      created_at: string;
    };
    const s = shopMap.get(b.shop_id) as
      | { shop_name: string; category: string }
      | undefined;
    const srv = b.service_id
      ? (srvMap.get(b.service_id) as { service_name: string; price: number } | undefined)
      : undefined;
    return {
      ...b,
      shop_name: s?.shop_name ?? "Venue",
      shop_category: s?.category ?? "",
      service_name: srv?.service_name ?? "General Reservation",
      service_price: srv?.price ?? 0,
    };
  });

  if (filters.status && filters.status !== "All") {
    list = list.filter((b) => b.booking_status === filters.status);
  }
  if (filters.q) {
    const q = filters.q.toLowerCase();
    list = list.filter(
      (b) =>
        b.booking_code.toLowerCase().includes(q) ||
        b.customer_name.toLowerCase().includes(q) ||
        b.shop_name.toLowerCase().includes(q)
    );
  }

  return list.sort(
    (a, b) =>
      b.booking_date.localeCompare(a.booking_date) ||
      b.booking_time.localeCompare(a.booking_time) ||
      b.created_at.localeCompare(a.created_at)
  );
}

export async function storeUpdateAdminBookingStatus(
  idOrCode: string,
  status: string
) {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    const res = db
      .prepare(
        `UPDATE bookings SET booking_status = ? WHERE booking_id = ? OR booking_code = ?`
      )
      .run(status, idOrCode, idOrCode);
    return res.changes > 0;
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  let docSnap = await fdb.collection("bookings").doc(idOrCode).get();
  if (!docSnap.exists) {
    const byCode = await fdb
      .collection("bookings")
      .where("booking_code", "==", idOrCode)
      .limit(1)
      .get();
    if (byCode.empty) return false;
    docSnap = byCode.docs[0];
  }

  const b = docSnap.data() as {
    shop_id: string;
    booking_date: string;
    booking_time: string;
  };
  const slotKey = `${b.shop_id}_${b.booking_date}_${b.booking_time.replace(":", "-")}`;
  const batch = fdb.batch();
  batch.update(docSnap.ref, { booking_status: status });
  if (status === "Cancelled" || status === "Rejected") {
    batch.delete(fdb.collection("slot_locks").doc(slotKey));
  }
  await batch.commit();
  return true;
}

export async function storeBlockAdminSlot(params: {
  shopId: string;
  date: string;
  time: string;
  reason: string;
}) {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    db.prepare(
      `INSERT OR IGNORE INTO blocked_slots (block_id, shop_id, slot_date, slot_time, reason)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      `blk-${crypto.randomUUID().slice(0, 8)}`,
      params.shopId,
      params.date,
      params.time,
      params.reason
    );
    return;
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const slotKey = `${params.shopId}_${params.date}_${params.time.replace(":", "-")}`;
  await fdb.collection("blocked_slots").doc(slotKey).set({
    block_id: slotKey,
    shop_id: params.shopId,
    slot_date: params.date,
    slot_time: params.time,
    reason: params.reason,
  });
}

export async function storeUnblockAdminSlot(params: {
  shopId: string;
  date: string;
  time: string;
}) {
  if (!isFirestoreConfigured()) {
    const db = getDb();
    db.prepare(
      `DELETE FROM blocked_slots WHERE shop_id = ? AND slot_date = ? AND slot_time = ?`
    ).run(params.shopId, params.date, params.time);
    return;
  }

  await ensureFirestoreSeeded();
  const fdb = getFirestoreDb();
  const slotKey = `${params.shopId}_${params.date}_${params.time.replace(":", "-")}`;
  await fdb.collection("blocked_slots").doc(slotKey).delete();
}

export { INACTIVITY_TIMEOUT_MS };
