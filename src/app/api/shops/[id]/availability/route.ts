import { NextRequest, NextResponse } from "next/server";
import { storeGetShopSlotsForDate } from "@/lib/store";
import { isValidDateYMD } from "@/lib/validation";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const date =
    searchParams.get("date") || new Date().toISOString().slice(0, 10);

  if (!isValidDateYMD(date)) {
    return NextResponse.json(
      { error: "Invalid date format (expected YYYY-MM-DD)." },
      { status: 400 }
    );
  }

  const availability = await storeGetShopSlotsForDate(id, date);
  return NextResponse.json({ date, ...availability });
}
