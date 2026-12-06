import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import { storeGetAdminAnalytics } from "@/lib/store";

export async function GET() {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const data = await storeGetAdminAnalytics();
  return NextResponse.json(data);
}
