import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { getActivePromotions, getPublicShops } from "@/lib/queries";
import { HomeMarketplace } from "@/components/HomeMarketplace";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { session } = await getCurrentSession(true);
  if (!session) {
    redirect("/login");
  }

  const initialShops = getPublicShops({ sort: "popularity" });
  const initialPromotions = getActivePromotions();

  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-6 py-20 text-sm text-[#202020]/60">
          Loading curated marketplace...
        </div>
      }
    >
      <HomeMarketplace
        initialShops={initialShops}
        initialPromotions={initialPromotions}
      />
    </Suspense>
  );
}
