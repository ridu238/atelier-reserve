import { redirect } from "next/navigation";
import { BookingsClient } from "@/components/BookingsClient";
import { getCurrentSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function BookingsPage() {
  const { session } = await getCurrentSession(true);
  if (!session) {
    redirect("/login?next=/bookings");
  }

  return <BookingsClient />;
}
