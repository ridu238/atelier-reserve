import { NextRequest, NextResponse } from "next/server";
import { storeGetShopDetails } from "@/lib/store";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const shop = await storeGetShopDetails(id, false);
  if (!shop) {
    return NextResponse.json({ error: "Shop not found." }, { status: 404 });
  }
  return NextResponse.json({ shop });
}
