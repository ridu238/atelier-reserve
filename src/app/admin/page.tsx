import { redirect } from "next/navigation";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";
import { getCurrentSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const { session } = await getCurrentSession(true);

  if (!session || session.role !== "admin") {
    redirect("/admin/login");
  }

  return <AdminDashboardClient adminName={session.displayName} />;
}
