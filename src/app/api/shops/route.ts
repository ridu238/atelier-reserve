import { NextRequest, NextResponse } from "next/server";
import { storeGetActivePromotions, storeGetPublicShops } from "@/lib/store";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category") || "All";
  const q = searchParams.get("q") || "";
  const sort = searchParams.get("sort") || "popularity";

  const [shops, promotions] = await Promise.all([
    storeGetPublicShops({ category, q, sort }),
    storeGetActivePromotions(),
  ]);

  return NextResponse.json({
    shops,
    promotions,
  });
}
