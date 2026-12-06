import { NextResponse } from "next/server";
import { storeHealthCheck } from "@/lib/store";

export async function GET() {
  try {
    const info = await storeHealthCheck();
    return NextResponse.json(info);
  } catch {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }
}
