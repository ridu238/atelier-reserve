import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import {
  storeBlockAdminSlot,
  storeGetShopSlotsForDate,
  storeUnblockAdminSlot,
} from "@/lib/store";
import { isValidDateYMD, isValidTimeHM, sanitizeText } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const shopId = sanitizeText(searchParams.get("shopId") || "", 60);
  const date = searchParams.get("date") || new Date().toISOString().slice(0, 10);

  if (!shopId || !isValidDateYMD(date)) {
    return NextResponse.json(
      { error: "Valid shopId and date (YYYY-MM-DD) are required." },
      { status: 400 }
    );
  }

  const availability = await storeGetShopSlotsForDate(shopId, date);
  return NextResponse.json({ shopId, date, ...availability });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = (await req.json()) as {
      shopId?: string;
      date?: string;
      time?: string;
      reason?: string;
    };

    const shopId = sanitizeText(body.shopId, 60);
    if (!shopId || !isValidDateYMD(body.date) || !isValidTimeHM(body.time)) {
      return NextResponse.json(
        { error: "Valid shopId, date, and time are required." },
        { status: 400 }
      );
    }

    await storeBlockAdminSlot({
      shopId,
      date: body.date,
      time: body.time,
      reason: sanitizeText(body.reason || "Blocked by administrator", 100),
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to block time slot." },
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
  const shopId = sanitizeText(searchParams.get("shopId") || "", 60);
  const date = searchParams.get("date") || "";
  const time = searchParams.get("time") || "";

  if (!shopId || !isValidDateYMD(date) || !isValidTimeHM(time)) {
    return NextResponse.json(
      { error: "Valid shopId, date, and time are required." },
      { status: 400 }
    );
  }

  await storeUnblockAdminSlot({ shopId, date, time });
  return NextResponse.json({ ok: true });
}
