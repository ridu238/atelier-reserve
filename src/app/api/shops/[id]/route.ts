import { NextRequest, NextResponse } from "next/server";
import { getShopDetails } from "@/lib/queries";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const shop = getShopDetails(id, false);
  if (!shop) {
    return NextResponse.json({ error: "Shop not found." }, { status: 404 });
  }
  return NextResponse.json({ shop });
}
