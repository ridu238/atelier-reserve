import { NextRequest, NextResponse } from "next/server";
import { getActivePromotions, getPublicShops } from "@/lib/queries";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category") || "All";
  const q = searchParams.get("q") || "";
  const sort = searchParams.get("sort") || "popularity";

  const shops = getPublicShops({ category, q, sort });
  const promotions = getActivePromotions();

  return NextResponse.json({
    shops,
    promotions,
  });
}
