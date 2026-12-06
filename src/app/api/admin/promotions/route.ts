import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isValidDateYMD, isValidMediaUrl, sanitizeText } from "@/lib/validation";

export async function GET() {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT p.*, s.shop_name
       FROM promotions p
       JOIN shops s ON s.shop_id = p.shop_id
       ORDER BY p.end_date DESC`
    )
    .all() as Array<{
    promotion_id: string;
    shop_id: string;
    shop_name: string;
    title: string;
    description: string;
    discount: string;
    banner_image: string;
    start_date: string;
    end_date: string;
    is_active: number;
    created_at: string;
  }>;

  const today = new Date().toISOString().slice(0, 10);
  return NextResponse.json({
    promotions: rows.map((r) => ({
      ...r,
      is_active: Boolean(r.is_active),
      is_expired: r.end_date < today,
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
      shop_id?: string;
      title?: string;
      description?: string;
      discount?: string;
      banner_image?: string;
      start_date?: string;
      end_date?: string;
    };

    const shopId = sanitizeText(body.shop_id, 60);
    const title = sanitizeText(body.title, 120);
    const description = sanitizeText(body.description || "", 400);
    const discount = sanitizeText(body.discount, 40);
    const startDate = body.start_date;
    const endDate = body.end_date;

    if (!shopId || !title || !discount) {
      return NextResponse.json(
        { error: "Shop, promotion title, and discount badge are required." },
        { status: 400 }
      );
    }
    if (!isValidDateYMD(startDate) || !isValidDateYMD(endDate) || endDate < startDate) {
      return NextResponse.json(
        { error: "Please provide valid start and end dates (end >= start)." },
        { status: 400 }
      );
    }

    const db = getDb();
    const shop = db
      .prepare(`SELECT shop_id, cover_image FROM shops WHERE shop_id = ? LIMIT 1`)
      .get(shopId) as { shop_id: string; cover_image: string } | undefined;
    if (!shop) {
      return NextResponse.json({ error: "Selected shop not found." }, { status: 404 });
    }

    const bannerImage = isValidMediaUrl(body.banner_image)
      ? body.banner_image!.trim()
      : shop.cover_image;

    const promoId = `promo-${crypto.randomUUID().slice(0, 8)}`;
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

    return NextResponse.json({ ok: true, promotion_id: promoId }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to create promotion." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  if (searchParams.get("expired") === "true") {
    const today = new Date().toISOString().slice(0, 10);
    const db = getDb();
    const res = db
      .prepare(`DELETE FROM promotions WHERE end_date < ?`)
      .run(today);
    return NextResponse.json({ ok: true, deletedCount: res.changes });
  }

  return NextResponse.json({ error: "Invalid delete query." }, { status: 400 });
}
