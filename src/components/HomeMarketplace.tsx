"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  Flame,
  Search,
  Sparkles,
  Star,
  TrendingUp,
  X,
} from "lucide-react";
import { CATEGORIES } from "@/lib/constants";
import type { PublicShopSummary, ShopPromotion } from "@/lib/queries";
import { useApp } from "./AppProviders";
import { ShopCard } from "./ShopCard";

interface HomeMarketplaceProps {
  initialShops: PublicShopSummary[];
  initialPromotions: ShopPromotion[];
}

export function HomeMarketplace({
  initialShops,
  initialPromotions,
}: HomeMarketplaceProps) {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const { playSound } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>(initialQuery);
  const [sortBy, setSortBy] = useState<"popularity" | "rating" | "newest">(
    "popularity"
  );
  const [shops, setShops] = useState<PublicShopSummary[]>(initialShops);
  const [loading, setLoading] = useState(false);

  const heroRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const heroImageY = useTransform(scrollYProgress, [0, 1], ["0%", "14%"]);
  const heroOpacity = useTransform(scrollYProgress, [0, 0.9], [1, 0.35]);

  useEffect(() => {
    const qParam = searchParams.get("q") || "";
    setSearchQuery(qParam);
  }, [searchParams]);

  // Fetch filtered/sorted shops from backend API whenever filters change
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (selectedCategory !== "All") params.set("category", selectedCategory);
        if (searchQuery.trim()) params.set("q", searchQuery.trim());
        params.set("sort", sortBy);

        const res = await fetch(`/api/shops?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { shops: PublicShopSummary[] };
        if (active) {
          setShops(data.shops);
        }
      } catch {
        // ignore abort
      } finally {
        if (active) setLoading(false);
      }
    }

    const timer = setTimeout(load, 160);
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [selectedCategory, searchQuery, sortBy]);

  const featuredShops = initialShops.filter((s) => s.is_featured).slice(0, 3);
  const popularShops = [...initialShops]
    .sort((a, b) => b.booking_count - a.booking_count || b.rating - a.rating)
    .slice(0, 3);

  const allCategories = ["All", ...CATEGORIES];

  return (
    <div className="min-h-screen">
      {/* Cinematic Hero Section */}
      <section
        ref={heroRef}
        className="relative overflow-hidden border-b border-[#EAE5DC] bg-[#EAE5DC]/45"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 space-y-6"
            >
              <div className="inline-flex items-center gap-2 rounded-full bg-white/90 border border-[#EAE5DC] px-4 py-1.5 text-xs font-medium text-[#202020]">
                <span className="w-2 h-2 rounded-full bg-[#C6A875]" />
                <span>Curated Local Venues • Privacy-First Reservations</span>
              </div>

              <h1 className="font-serif-display text-4xl sm:text-5xl lg:text-6xl leading-[1.06] tracking-tight text-[#202020]">
                Reserve extraordinary local experiences.
              </h1>

              <p className="text-base sm:text-lg text-[#202020]/70 max-w-xl leading-relaxed">
                From candlelit tasting rooms and architectural salons to private
                wellness suites and detailing ateliers — discover vetted spaces
                and book in moments without intrusive forms.
              </p>

              {/* Hero Search Bar */}
              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <div className="flex-1 flex items-center bg-white border border-[#EAE5DC] rounded-full px-4 py-3 shadow-[0_8px_24px_rgba(32,32,32,0.05)] focus-within:border-[#C6A875] transition">
                  <Search className="w-4 h-4 text-[#202020]/45 mr-3 shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by venue, neighborhood, or craft..."
                    className="w-full bg-transparent text-sm text-[#202020] placeholder:text-[#202020]/40 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="text-[#202020]/45 hover:text-[#202020]"
                      aria-label="Clear search"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <a
                  href="#discover"
                  onClick={() => playSound("click")}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#202020] text-[#F8F7F4] px-7 py-3.5 text-sm font-medium hover:bg-[#333333] active:scale-[0.98] transition shrink-0"
                >
                  <span>Explore Venues</span>
                  <ArrowRight className="w-4 h-4 text-[#C6A875]" />
                </a>
              </div>

              {/* Grounded Live Marketplace Stats */}
              <div className="pt-4 grid grid-cols-3 gap-6 max-w-md border-t border-[#EAE5DC]">
                <div>
                  <p className="font-serif-display text-2xl text-[#202020]">
                    {initialShops.length}
                  </p>
                  <p className="text-xs text-[#202020]/55">Curated Houses</p>
                </div>
                <div>
                  <p className="font-serif-display text-2xl text-[#202020]">
                    {initialPromotions.length}
                  </p>
                  <p className="text-xs text-[#202020]/55">Active Privileges</p>
                </div>
                <div>
                  <p className="font-serif-display text-2xl text-[#202020]">
                    5 min
                  </p>
                  <p className="text-xs text-[#202020]/55">Privacy Auto-Lock</p>
                </div>
              </div>
            </motion.div>

            {/* Cinematic Parallax Visual Frame */}
            <motion.div
              style={{ y: heroImageY, opacity: heroOpacity }}
              className="lg:col-span-6"
            >
              <div className="relative rounded-[2rem] overflow-hidden shadow-[0_24px_60px_rgba(32,32,32,0.14)] border border-white/60 aspect-[16/11] bg-[#EAE5DC]">
                <img
                  src="/images/shops/hero-atelier.jpg"
                  alt="Atelier Reserve luxury hospitality interior"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#202020]/60 via-transparent to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 glass-panel rounded-2xl p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.18em] text-[#9c7e4c] font-semibold">
                      Editorial Spotlight
                    </p>
                    <p className="font-serif-display text-lg text-[#202020]">
                      {featuredShops[0]?.shop_name || "Osteria Travertino"}
                    </p>
                  </div>
                  {featuredShops[0] && (
                    <Link
                      href={`/shops/${featuredShops[0].slug}`}
                      onClick={() => playSound("transition")}
                      className="rounded-full bg-[#202020] text-[#F8F7F4] px-4 py-2 text-xs font-medium hover:bg-[#333] transition shrink-0"
                    >
                      View Profile
                    </Link>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Horizontal Scrolling Category Navigation */}
      <section
        id="discover"
        className="sticky top-18 z-30 glass-panel border-b border-[#EAE5DC]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
            {allCategories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    playSound("pop");
                  }}
                  className={`relative px-4 py-2 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "text-[#F8F7F4]"
                      : "text-[#202020]/70 hover:text-[#202020] bg-white/70 border border-[#EAE5DC]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="activeCategoryPill"
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute inset-0 rounded-full bg-[#202020] -z-10"
                    />
                  )}
                  <span className="relative z-10">{cat}</span>
                </button>
              );
            })}
          </div>

          {/* Sort Controls */}
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            <span className="text-xs text-[#202020]/50">Sort:</span>
            <div className="inline-flex bg-white border border-[#EAE5DC] rounded-full p-0.5">
              {(
                [
                  { id: "popularity", label: "Popular" },
                  { id: "rating", label: "Top Rated" },
                  { id: "newest", label: "Newest" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSortBy(opt.id);
                    playSound("click");
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                    sortBy === opt.id
                      ? "bg-[#EAE5DC] text-[#202020]"
                      : "text-[#202020]/60 hover:text-[#202020]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Main Discovery Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-8">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#C6A875] font-semibold mb-1">
              Directory
            </p>
            <h2 className="font-serif-display text-3xl text-[#202020]">
              {selectedCategory === "All"
                ? "Curated Local Businesses"
                : selectedCategory}
            </h2>
          </div>
          <p className="text-sm text-[#202020]/60">
            Showing {shops.length} {shops.length === 1 ? "venue" : "venues"}
            {searchQuery ? ` matching "${searchQuery}"` : ""}
          </p>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="bg-white rounded-3xl border border-[#EAE5DC] overflow-hidden animate-pulse"
              >
                <div className="aspect-[16/10] bg-[#EAE5DC]/60" />
                <div className="p-5 space-y-3">
                  <div className="h-5 w-2/3 bg-[#EAE5DC]/70 rounded-full" />
                  <div className="h-3.5 w-1/2 bg-[#EAE5DC]/50 rounded-full" />
                  <div className="h-10 w-full bg-[#EAE5DC]/40 rounded-2xl" />
                </div>
              </div>
            ))}
          </div>
        ) : shops.length === 0 ? (
          <div className="bg-white rounded-3xl border border-[#EAE5DC] p-12 text-center max-w-xl mx-auto">
            <p className="font-serif-display text-2xl text-[#202020] mb-2">
              No matching venues found
            </p>
            <p className="text-sm text-[#202020]/65 mb-6">
              Try clearing your search keyword or switching to another category.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("All");
                setSearchQuery("");
                playSound("click");
              }}
              className="rounded-full bg-[#202020] text-[#F8F7F4] px-6 py-2.5 text-sm font-medium hover:bg-[#333] transition"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {shops.map((shop, idx) => (
              <ShopCard key={shop.shop_id} shop={shop} index={idx} />
            ))}
          </div>
        )}
      </section>

      {/* Featured Shops Section */}
      {featuredShops.length > 0 && selectedCategory === "All" && !searchQuery && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-[#EAE5DC]">
          <div className="flex items-center justify-between mb-8">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#C6A875] font-semibold mb-1 flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 fill-[#C6A875]" />
                <span>Editor&apos;s Selection</span>
              </p>
              <h2 className="font-serif-display text-3xl text-[#202020]">
                Featured Houses
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {featuredShops.map((shop, idx) => (
              <ShopCard key={`feat-${shop.shop_id}`} shop={shop} index={idx} />
            ))}
          </div>
        </section>
      )}

      {/* Popular Shops Section */}
      {popularShops.length > 0 && selectedCategory === "All" && !searchQuery && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-[#EAE5DC]">
          <div className="flex items-center justify-between mb-8">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#C6A875] font-semibold mb-1 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Most Reserved</span>
              </p>
              <h2 className="font-serif-display text-3xl text-[#202020]">
                Popular Destinations
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {popularShops.map((shop, idx) => (
              <div key={`pop-${shop.shop_id}`} className="relative">
                <span className="absolute -top-3 -left-2 z-10 w-8 h-8 rounded-full bg-[#202020] text-[#C6A875] font-serif-display text-sm flex items-center justify-center shadow-md">
                  #{idx + 1}
                </span>
                <ShopCard shop={shop} index={idx} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Promotions Section */}
      {initialPromotions.length > 0 && (
        <section
          id="promotions"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-[#EAE5DC]"
        >
          <div className="mb-8">
            <p className="text-xs uppercase tracking-[0.2em] text-[#C6A875] font-semibold mb-1 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Limited Time</span>
            </p>
            <h2 className="font-serif-display text-3xl text-[#202020]">
              Seasonal Privileges & Promotions
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {initialPromotions.map((promo, i) => (
              <motion.div
                key={promo.promotion_id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: "some" }}
                transition={{ duration: 0.35, delay: i * 0.05 }}
                className="group relative rounded-3xl overflow-hidden bg-[#202020] text-[#F8F7F4] min-h-[230px] flex items-end shadow-[0_14px_38px_rgba(32,32,32,0.12)]"
              >
                <img
                  src={promo.banner_image}
                  alt={promo.title}
                  loading="lazy"
                  className="absolute inset-0 w-full h-full object-cover opacity-55 group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#202020] via-[#202020]/65 to-transparent" />

                <div className="relative z-10 p-6 w-full flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-2 max-w-md">
                    <div className="flex items-center gap-2">
                      <span className="bg-[#C6A875] text-[#202020] px-3 py-1 rounded-full text-[11px] font-bold tracking-wide flex items-center gap-1">
                        <Flame className="w-3 h-3" />
                        {promo.discount}
                      </span>
                      <span className="text-xs text-[#F8F7F4]/75">
                        {promo.shop_name}
                      </span>
                    </div>
                    <h3 className="font-serif-display text-2xl text-white">
                      {promo.title}
                    </h3>
                    <p className="text-xs text-white/80 leading-relaxed">
                      {promo.description}
                    </p>
                    <p className="text-[11px] text-[#C6A875] flex items-center gap-1.5">
                      <Calendar className="w-3 h-3" />
                      <span>
                        Valid {promo.start_date} to {promo.end_date}
                      </span>
                    </p>
                  </div>

                  <Link
                    href={`/shops/${promo.shop_slug}`}
                    onClick={() => playSound("click")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#F8F7F4] text-[#202020] px-5 py-2.5 text-xs font-semibold hover:bg-[#EAE5DC] transition shrink-0 self-start sm:self-end"
                  >
                    <span>Claim Offer</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
