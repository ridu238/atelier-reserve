import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET() {
  try {
    const db = getDb();
    const row = db.prepare("SELECT COUNT(*) AS shops FROM shops").get() as {
      shops: number;
    };
    return NextResponse.json({ status: "ok", shops: row.shops });
  } catch {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }
}
