import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import {
  storeDeleteAdminPromotion,
  storeUpdateAdminPromotion,
} from "@/lib/store";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  try {
    const body = (await req.json()) as Parameters<typeof storeUpdateAdminPromotion>[1];
    const res = await storeUpdateAdminPromotion(id, body);
    if ("error" in res) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to update promotion." },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const deleted = await storeDeleteAdminPromotion(id);
  if (!deleted) {
    return NextResponse.json(
      { error: "Promotion not found." },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true });
}
