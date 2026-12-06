import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import {
  storeCreateAdminPromotion,
  storeListAdminPromotions,
  storePurgeExpiredPromotions,
} from "@/lib/store";

export async function GET() {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const promotions = await storeListAdminPromotions();
  return NextResponse.json({ promotions });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = (await req.json()) as Parameters<typeof storeCreateAdminPromotion>[0];
    const result = await storeCreateAdminPromotion(body);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result, { status: 201 });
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
    const deletedCount = await storePurgeExpiredPromotions();
    return NextResponse.json({ ok: true, deletedCount });
  }

  return NextResponse.json({ error: "Invalid delete query." }, { status: 400 });
}
