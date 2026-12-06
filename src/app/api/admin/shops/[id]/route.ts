import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  isValidCategory,
  isValidMediaUrl,
  isValidOperatingHours,
  sanitizeText,
} from "@/lib/validation";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM shops WHERE shop_id = ? LIMIT 1`)
    .get(id) as Record<string, unknown> | undefined;

  if (!existing) {
    return NextResponse.json({ error: "Shop not found." }, { status: 404 });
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
      new_service?: {
        service_name: string;
        description: string;
        duration: number;
        price: number;
      };
      delete_service_id?: string;
    };

    if (body.new_service) {
      const sName = sanitizeText(body.new_service.service_name, 100);
      if (!sName) {
        return NextResponse.json(
          { error: "Service name is required." },
          { status: 400 }
        );
      }
      db.prepare(
        `INSERT INTO services (service_id, shop_id, service_name, description, duration, price, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`
      ).run(
        `srv-${crypto.randomUUID().slice(0, 8)}`,
        id,
        sName,
        sanitizeText(body.new_service.description || "", 300),
        Math.max(15, Math.min(480, Number(body.new_service.duration) || 60)),
        Math.max(0, Number(body.new_service.price) || 0)
      );
      return NextResponse.json({ ok: true });
    }

    if (body.delete_service_id) {
      db.prepare(`DELETE FROM services WHERE service_id = ? AND shop_id = ?`).run(
        body.delete_service_id,
        id
      );
      return NextResponse.json({ ok: true });
    }

    const shopName =
      body.shop_name !== undefined
        ? sanitizeText(body.shop_name, 100)
        : (existing.shop_name as string);
    const shortDesc =
      body.short_description !== undefined
        ? sanitizeText(body.short_description, 180)
        : (existing.short_description as string);
    const description =
      body.description !== undefined
        ? sanitizeText(body.description, 1500)
        : (existing.description as string);
    const category =
      body.category !== undefined
        ? isValidCategory(body.category)
          ? body.category
          : (existing.category as string)
        : (existing.category as string);
    const location =
      body.location !== undefined
        ? sanitizeText(body.location, 120)
        : (existing.location as string);
    const contact =
      body.contact_information !== undefined
        ? sanitizeText(body.contact_information, 160)
        : (existing.contact_information as string);
    const hours =
      body.operating_hours !== undefined &&
      isValidOperatingHours(body.operating_hours)
        ? JSON.stringify(body.operating_hours)
        : (existing.operating_hours as string);
    const coverImage =
      body.cover_image !== undefined && isValidMediaUrl(body.cover_image)
        ? body.cover_image.trim()
        : (existing.cover_image as string);
    const galleryImages = Array.isArray(body.gallery_images)
      ? JSON.stringify(body.gallery_images.filter((u) => isValidMediaUrl(u)))
      : (existing.gallery_images as string);
    const introVideo =
      body.introduction_video !== undefined
        ? isValidMediaUrl(body.introduction_video)
          ? body.introduction_video.trim()
          : ""
        : (existing.introduction_video as string);
    const googlePlaceId =
      body.google_place_id !== undefined
        ? sanitizeText(body.google_place_id, 120)
        : (existing.google_place_id as string);
    const isFeatured =
      body.is_featured !== undefined
        ? body.is_featured
          ? 1
          : 0
        : (existing.is_featured as number);
    const isActive =
      body.is_active !== undefined
        ? body.is_active
          ? 1
          : 0
        : (existing.is_active as number);

    db.prepare(
      `UPDATE shops SET
        shop_name = ?, short_description = ?, description = ?, category = ?,
        location = ?, contact_information = ?, operating_hours = ?,
        cover_image = ?, gallery_images = ?, introduction_video = ?,
        google_place_id = ?, is_featured = ?, is_active = ?
       WHERE shop_id = ?`
    ).run(
      shopName,
      shortDesc,
      description,
      category,
      location,
      contact,
      hours,
      coverImage,
      galleryImages,
      introVideo,
      googlePlaceId,
      isFeatured,
      isActive,
      id
    );

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to update shop." },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const db = getDb();
  const res = db.prepare(`DELETE FROM shops WHERE shop_id = ?`).run(id);
  if (res.changes === 0) {
    return NextResponse.json({ error: "Shop not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
