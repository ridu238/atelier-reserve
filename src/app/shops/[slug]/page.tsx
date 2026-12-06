import { notFound, redirect } from "next/navigation";
import { ShopProfileView } from "@/components/ShopProfileView";
import { getCurrentSession } from "@/lib/auth";
import { storeGetShopDetails } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ShopPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { session } = await getCurrentSession(true);
  if (!session) {
    redirect(`/login?next=${encodeURIComponent(`/shops/${slug}`)}`);
  }

  const shop = await storeGetShopDetails(slug, false);

  if (!shop) {
    notFound();
  }

  return <ShopProfileView shop={shop} />;
}
