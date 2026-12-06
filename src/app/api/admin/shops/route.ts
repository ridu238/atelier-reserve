import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import { storeCreateAdminShop, storeListAdminShops } from "@/lib/store";

export async function GET() {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const shops = await storeListAdminShops();
  return NextResponse.json({ shops });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = (await req.json()) as Parameters<typeof storeCreateAdminShop>[0];
    const result = await storeCreateAdminShop(body);
    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create shop.";
    return NextResponse.json(
      { error: msg.replace("VALIDATION:", "") },
      { status: 400 }
    );
  }
}
