import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import { DEFAULT_OPERATING_HOURS } from "@/lib/constants";
import { getDb } from "@/lib/db";
import {
  isValidCategory,
  isValidMediaUrl,
  isValidOperatingHours,
  sanitizeSlug,
  sanitizeText,
} from "@/lib/validation";

export async function GET() {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT s.*,
        (SELECT COUNT(*) FROM bookings b WHERE b.shop_id = s.shop_id) AS total_bookings
       FROM shops s
       ORDER BY s.created_at DESC`
    )
    .all() as Array<{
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
    total_bookings: number;
  }>;

  const services = db
    .prepare(`SELECT * FROM services ORDER BY price ASC`)
    .all() as Array<{
    service_id: string;
    shop_id: string;
    service_name: string;
    description: string;
    duration: number;
    price: number;
    is_active: number;
  }>;

  const servicesByShop = new Map<string, typeof services>();
  for (const srv of services) {
    const list = servicesByShop.get(srv.shop_id) ?? [];
    list.push(srv);
    servicesByShop.set(srv.shop_id, list);
  }

  return NextResponse.json({
    shops: rows.map((r) => ({
      ...r,
      operating_hours: JSON.parse(r.operating_hours),
      gallery_images: JSON.parse(r.gallery_images),
      is_featured: Boolean(r.is_featured),
      is_active: Boolean(r.is_active),
      services: (servicesByShop.get(r.shop_id) ?? []).map((s) => ({
        ...s,
        is_active: Boolean(s.is_active),
      })),
    })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = (await req.json()) as {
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
    };

    const shopName = sanitizeText(body.shop_name, 100);
    const shortDesc = sanitizeText(body.short_description, 180);
    const description = sanitizeText(body.description || shortDesc, 1500);
    const location = sanitizeText(body.location, 120);
    const contact = sanitizeText(body.contact_information, 160);
    const category = body.category;

    if (!shopName || shopName.length < 2) {
      return NextResponse.json(
        { error: "Shop name is required." },
        { status: 400 }
      );
    }
    if (!isValidCategory(category)) {
      return NextResponse.json(
        { error: "Please select a valid category." },
        { status: 400 }
      );
    }
    if (!location) {
      return NextResponse.json(
        { error: "General location is required." },
        { status: 400 }
      );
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

    const db = getDb();
    const shopId = `shop-${crypto.randomUUID().slice(0, 8)}`;
    let baseSlug = sanitizeSlug(shopName) || shopId;
    const slugConflict = db
      .prepare(`SELECT shop_id FROM shops WHERE slug = ? LIMIT 1`)
      .get(baseSlug);
    if (slugConflict) {
      baseSlug = `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`;
    }

    const createdAt = new Date().toISOString();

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
          const dur = Math.max(15, Math.min(480, Number(srv.duration) || 60));
          const price = Math.max(0, Number(srv.price) || 0);
          insertSrv.run(
            `srv-${crypto.randomUUID().slice(0, 8)}`,
            shopId,
            sName,
            sanitizeText(srv.description || "", 300),
            dur,
            price
          );
        }
      }

      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }

    return NextResponse.json({ ok: true, shop_id: shopId, slug: baseSlug }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to create shop." },
      { status: 400 }
    );
  }
}
