import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isValidDateYMD, isValidMediaUrl, sanitizeText } from "@/lib/validation";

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
    .prepare(`SELECT * FROM promotions WHERE promotion_id = ? LIMIT 1`)
    .get(id) as Record<string, unknown> | undefined;

  if (!existing) {
    return NextResponse.json(
      { error: "Promotion not found." },
      { status: 404 }
    );
  }

  try {
    const body = (await req.json()) as {
      title?: string;
      description?: string;
      discount?: string;
      banner_image?: string;
      start_date?: string;
      end_date?: string;
      is_active?: boolean;
    };

    const startDate =
      body.start_date !== undefined && isValidDateYMD(body.start_date)
        ? body.start_date
        : (existing.start_date as string);
    const endDate =
      body.end_date !== undefined && isValidDateYMD(body.end_date)
        ? body.end_date
        : (existing.end_date as string);

    if (endDate < startDate) {
      return NextResponse.json(
        { error: "End date must be on or after start date." },
        { status: 400 }
      );
    }

    db.prepare(
      `UPDATE promotions SET
        title = ?, description = ?, discount = ?, banner_image = ?,
        start_date = ?, end_date = ?, is_active = ?
       WHERE promotion_id = ?`
    ).run(
      body.title !== undefined
        ? sanitizeText(body.title, 120)
        : (existing.title as string),
      body.description !== undefined
        ? sanitizeText(body.description, 400)
        : (existing.description as string),
      body.discount !== undefined
        ? sanitizeText(body.discount, 40)
        : (existing.discount as string),
      body.banner_image !== undefined && isValidMediaUrl(body.banner_image)
        ? body.banner_image.trim()
        : (existing.banner_image as string),
      startDate,
      endDate,
      body.is_active !== undefined
        ? body.is_active
          ? 1
          : 0
        : (existing.is_active as number),
      id
    );

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to update promotion." },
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
  const res = db
    .prepare(`DELETE FROM promotions WHERE promotion_id = ?`)
    .run(id);
  if (res.changes === 0) {
    return NextResponse.json(
      { error: "Promotion not found." },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true });
}
