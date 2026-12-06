import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import { storeUpdateAdminBookingStatus } from "@/lib/store";
import { isValidBookingStatus } from "@/lib/validation";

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
    const body = (await req.json()) as { status?: string };
    if (!isValidBookingStatus(body.status)) {
      return NextResponse.json(
        { error: "Invalid booking status." },
        { status: 400 }
      );
    }

    const updated = await storeUpdateAdminBookingStatus(id, body.status);
    if (!updated) {
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, status: body.status });
  } catch {
    return NextResponse.json(
      { error: "Failed to update booking status." },
      { status: 400 }
    );
  }
}
