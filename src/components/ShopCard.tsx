"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, MapPin, Sparkles, Star } from "lucide-react";
import type { PublicShopSummary } from "@/lib/queries";
import { useApp } from "./AppProviders";

export function ShopCard({
  shop,
  index = 0,
}: {
  shop: PublicShopSummary;
  index?: number;
}) {
  const { playSound } = useApp();

  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        duration: 0.38,
        delay: Math.min(index * 0.05, 0.25),
        ease: [0.22, 1, 0.36, 1],
      }}
      className="group bg-white rounded-3xl overflow-hidden border border-[#EAE5DC] shadow-[0_8px_30px_rgba(32,32,32,0.04)] hover:shadow-[0_18px_45px_rgba(32,32,32,0.09)] transition-shadow duration-300 flex flex-col"
    >
      <Link
        href={`/shops/${shop.slug}`}
        onClick={() => playSound("transition")}
        className="relative aspect-[16/10] overflow-hidden bg-[#EAE5DC]"
      >
        <img
          src={shop.cover_image}
          alt={shop.shop_name}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#202020]/55 via-transparent to-transparent" />

        {/* Category pill */}
        <span className="absolute top-3.5 left-3.5 glass-panel px-3 py-1 rounded-full text-[11px] font-medium tracking-wide text-[#202020]">
          {shop.category}
        </span>

        {/* Promotion Badge */}
        {shop.active_promotion && (
          <span className="absolute top-3.5 right-3.5 bg-[#C6A875] text-[#202020] px-3 py-1 rounded-full text-[11px] font-semibold tracking-wide flex items-center gap-1 shadow-sm">
            <Sparkles className="w-3 h-3" />
            {shop.active_promotion.discount}
          </span>
        )}

        {/* Rating overlay */}
        <div className="absolute bottom-3.5 left-3.5 flex items-center gap-1.5 text-white text-xs font-medium">
          <Star className="w-3.5 h-3.5 fill-[#C6A875] text-[#C6A875]" />
          <span>{shop.rating.toFixed(1)}</span>
          <span className="text-white/75">({shop.review_count})</span>
        </div>
      </Link>

      <div className="p-5 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-2 mb-1.5">
          <Link
            href={`/shops/${shop.slug}`}
            onClick={() => playSound("transition")}
            className="font-serif-display text-xl text-[#202020] group-hover:text-[#9c7e4c] transition-colors leading-snug"
          >
            {shop.shop_name}
          </Link>
        </div>

        <p className="flex items-center gap-1.5 text-xs text-[#202020]/55 mb-3">
          <MapPin className="w-3.5 h-3.5 text-[#C6A875] shrink-0" />
          <span className="truncate">{shop.location}</span>
        </p>

        <p className="text-sm text-[#202020]/70 leading-relaxed line-clamp-2 mb-5 flex-1">
          {shop.short_description}
        </p>

        <div className="pt-3.5 border-t border-[#EAE5DC]/80 flex items-center justify-between gap-3">
          <span className="text-xs text-[#202020]/55">
            {shop.booking_count} {shop.booking_count === 1 ? "booking" : "bookings"}
          </span>

          <Link
            href={`/shops/${shop.slug}`}
            onClick={() => playSound("click")}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#202020] text-[#F8F7F4] px-4 py-2 text-xs font-medium hover:bg-[#333333] active:scale-[0.97] transition"
          >
            <span>Book Now</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#C6A875]" />
          </Link>
        </div>
      </div>
    </motion.article>
  );
}
