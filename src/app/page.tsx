import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { storeGetActivePromotions, storeGetPublicShops } from "@/lib/store";
import { HomeMarketplace } from "@/components/HomeMarketplace";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { session } = await getCurrentSession(true);
  if (!session) {
    redirect("/login");
  }

  const [initialShops, initialPromotions] = await Promise.all([
    storeGetPublicShops({ sort: "popularity" }),
    storeGetActivePromotions(),
  ]);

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
