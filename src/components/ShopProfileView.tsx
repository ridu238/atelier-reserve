"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Award,
  Calendar,
  Clock,
  Expand,
  Info,
  MapPin,
  Maximize2,
  Pause,
  Phone,
  Play,
  Sparkles,
  Star,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { DAY_LABELS } from "@/lib/constants";
import type { ShopDetails } from "@/lib/queries";
import { useApp } from "./AppProviders";
import { BookingModal } from "./BookingModal";

interface ReviewResponse {
  mode: "live_google_places" | "demo_fallback";
  attribution: string;
  average_rating: number;
  total_reviews: number;
  reviews: Array<{
    review_id: string;
    author_name: string;
    rating: number;
    comment: string;
    review_date: string;
    source: string;
  }>;
}

export function ShopProfileView({ shop }: { shop: ShopDetails }) {
  const { playSound } = useApp();

  // Booking form MUST only appear after user clicks Book Now
  const [bookingOpen, setBookingOpen] = useState(false);

  // Media gallery state
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Custom video controls state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [progress, setProgress] = useState(0);

  // Google Maps reviews state
  const [reviewsData, setReviewsData] = useState<ReviewResponse | null>(null);
  const [loadingReviews, setLoadingReviews] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadReviews() {
      setLoadingReviews(true);
      try {
        const res = await fetch(`/api/shops/${shop.shop_id}/reviews`);
        if (!res.ok) return;
        const data = (await res.json()) as ReviewResponse;
        if (active) setReviewsData(data);
      } finally {
        if (active) setLoadingReviews(false);
      }
    }
    void loadReviews();
    return () => {
      active = false;
    };
  }, [shop.shop_id]);

  const toggleVideoPlay = () => {
    const v = videoRef.current;
    if (!v) return;
    playSound("click");
    if (v.paused) {
      void v.play();
      setIsPlaying(true);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const toggleVideoMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setIsMuted(v.muted);
  };

  const openBookingFlow = () => {
    playSound("transition");
    setBookingOpen(true);
  };

  return (
    <div className="min-h-screen pb-24">
      {/* Top Breadcrumb */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-4">
        <Link
          href="/"
          onClick={() => playSound("click")}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#202020]/65 hover:text-[#202020] transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Marketplace</span>
        </Link>
      </div>

      {/* Hero Cover + Media Gallery */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-5"
        >
          {/* Large Primary Photo */}
          <div className="lg:col-span-8 relative rounded-[2rem] overflow-hidden aspect-[16/10] bg-[#EAE5DC] shadow-[0_20px_50px_rgba(32,32,32,0.1)] group">
            <img
              src={shop.gallery_images[activePhotoIdx] || shop.cover_image}
              alt={`${shop.shop_name} view ${activePhotoIdx + 1}`}
              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#202020]/55 via-transparent to-transparent pointer-events-none" />

            <button
              type="button"
              onClick={() => {
                playSound("click");
                setLightboxOpen(true);
              }}
              aria-label="Expand image gallery"
              className="absolute top-4 right-4 glass-panel rounded-full p-2.5 text-[#202020] hover:bg-white transition"
            >
              <Expand className="w-4 h-4" />
            </button>

            <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4">
              <div className="text-white">
                <span className="inline-block glass-dark px-3 py-1 rounded-full text-[11px] font-medium mb-2">
                  {shop.category}
                </span>
                <h1 className="font-serif-display text-3xl sm:text-4xl lg:text-5xl text-white leading-tight">
                  {shop.shop_name}
                </h1>
                <p className="flex items-center gap-1.5 text-sm text-white/85 mt-1">
                  <MapPin className="w-4 h-4 text-[#C6A875]" />
                  <span>{shop.location}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Thumbnails + Intro Video Player */}
          <div className="lg:col-span-4 flex flex-col gap-4">
            {/* Photo Strip */}
            <div className="grid grid-cols-3 gap-2.5">
              {shop.gallery_images.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => {
                    setActivePhotoIdx(idx);
                    playSound("pop");
                  }}
                  className={`relative rounded-2xl overflow-hidden aspect-[4/3] border-2 transition ${
                    activePhotoIdx === idx
                      ? "border-[#202020] shadow-md"
                      : "border-transparent opacity-75 hover:opacity-100"
                  }`}
                >
                  <img
                    src={imgUrl}
                    alt={`Thumbnail ${idx + 1}`}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>

            {/* Shop Introduction Video with Custom Controls */}
            {shop.introduction_video ? (
              <div className="relative flex-1 rounded-3xl overflow-hidden bg-[#202020] border border-[#EAE5DC] min-h-[220px]">
                <video
                  ref={videoRef}
                  src={shop.introduction_video}
                  poster={shop.cover_image}
                  muted={isMuted}
                  playsInline
                  preload="metadata"
                  onTimeUpdate={() => {
                    const v = videoRef.current;
                    if (v && v.duration) {
                      setProgress((v.currentTime / v.duration) * 100);
                    }
                  }}
                  onEnded={() => setIsPlaying(false)}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25 pointer-events-none" />
                <div className="absolute top-3 left-3 glass-dark px-3 py-1 rounded-full text-[10px] uppercase tracking-widest text-[#F8F7F4]">
                  Venue Film
                </div>

                {/* Video Playback Controls */}
                <div className="absolute bottom-3 inset-x-3 flex items-center gap-2.5 glass-dark rounded-2xl px-3 py-2 text-white">
                  <button
                    type="button"
                    onClick={toggleVideoPlay}
                    aria-label={isPlaying ? "Pause video" : "Play video"}
                    className="w-7 h-7 rounded-full bg-white text-[#202020] flex items-center justify-center shrink-0 hover:bg-[#EAE5DC] transition"
                  >
                    {isPlaying ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5 ml-0.5" />
                    )}
                  </button>

                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={progress}
                    aria-label="Seek introduction video"
                    onChange={(e) => {
                      const v = videoRef.current;
                      const val = Number(e.target.value);
                      setProgress(val);
                      if (v && v.duration) {
                        v.currentTime = (val / 100) * v.duration;
                      }
                    }}
                    className="flex-1 accent-[#C6A875] h-1 cursor-pointer"
                  />

                  <button
                    type="button"
                    onClick={toggleVideoMute}
                    aria-label={isMuted ? "Unmute video" : "Mute video"}
                    className="text-white/80 hover:text-white"
                  >
                    {isMuted ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => videoRef.current?.requestFullscreen?.()}
                    aria-label="Fullscreen video"
                    className="text-white/80 hover:text-white"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 rounded-3xl bg-[#EAE5DC]/50 border border-[#EAE5DC] flex items-center justify-center p-6 text-xs text-[#202020]/55">
                No introduction film uploaded yet.
              </div>
            )}
          </div>
        </motion.div>
      </section>

      {/* Main Content Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left 8 Columns: Details, Performance, Promotions, Reviews */}
        <div className="lg:col-span-8 space-y-10">
          {/* C. Shop Performance (Strictly Data-Backed) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white rounded-3xl border border-[#EAE5DC] p-5">
              <p className="text-[11px] uppercase tracking-wider text-[#202020]/50">
                Avg Rating
              </p>
              <p className="font-serif-display text-3xl text-[#202020] mt-1 flex items-center gap-1.5">
                {shop.performance.average_rating.toFixed(1)}
                <Star className="w-5 h-5 fill-[#C6A875] text-[#C6A875]" />
              </p>
            </div>
            <div className="bg-white rounded-3xl border border-[#EAE5DC] p-5">
              <p className="text-[11px] uppercase tracking-wider text-[#202020]/50">
                Reviews
              </p>
              <p className="font-serif-display text-3xl text-[#202020] mt-1">
                {shop.performance.review_count}
              </p>
            </div>
            <div className="bg-white rounded-3xl border border-[#EAE5DC] p-5">
              <p className="text-[11px] uppercase tracking-wider text-[#202020]/50">
                Total Bookings
              </p>
              <p className="font-serif-display text-3xl text-[#202020] mt-1">
                {shop.performance.total_bookings}
              </p>
            </div>
            <div className="bg-white rounded-3xl border border-[#EAE5DC] p-5">
              <p className="text-[11px] uppercase tracking-wider text-[#202020]/50">
                Popularity
              </p>
              <p className="font-serif-display text-3xl text-[#202020] mt-1 flex items-center gap-1">
                #{shop.performance.popularity_rank}
                <span className="text-xs font-sans text-[#202020]/45">
                  /{shop.performance.total_active_shops}
                </span>
              </p>
            </div>
          </div>

          {/* B. Shop Description & Services */}
          <div className="bg-white rounded-3xl border border-[#EAE5DC] p-7 space-y-6">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#C6A875] font-semibold mb-2">
                About the House
              </p>
              <p className="text-base text-[#202020]/80 leading-relaxed">
                {shop.description}
              </p>
            </div>

            {shop.services.length > 0 && (
              <div className="pt-5 border-t border-[#EAE5DC]">
                <h2 className="font-serif-display text-2xl text-[#202020] mb-4">
                  Curated Services & Offerings
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {shop.services.map((srv) => (
                    <div
                      key={srv.service_id}
                      className="rounded-2xl bg-[#F8F7F4] border border-[#EAE5DC] p-4 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-semibold text-sm text-[#202020]">
                            {srv.service_name}
                          </h3>
                          <span className="font-serif-display text-lg text-[#202020]">
                            ${srv.price}
                          </span>
                        </div>
                        <p className="text-xs text-[#202020]/65 mt-1.5 leading-relaxed">
                          {srv.description}
                        </p>
                      </div>
                      <p className="text-[11px] text-[#9c7e4c] font-medium mt-3 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {srv.duration} minutes
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* D. Promotions */}
          {shop.promotions.length > 0 && (
            <div className="space-y-4">
              <h2 className="font-serif-display text-2xl text-[#202020] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#C6A875]" />
                <span>Active Privileges & Offers</span>
              </h2>
              <div className="space-y-4">
                {shop.promotions.map((promo) => (
                  <div
                    key={promo.promotion_id}
                    className="rounded-3xl bg-[#202020] text-[#F8F7F4] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg"
                  >
                    <div className="space-y-1.5">
                      <span className="inline-block bg-[#C6A875] text-[#202020] px-3 py-1 rounded-full text-[11px] font-bold">
                        {promo.discount}
                      </span>
                      <h3 className="font-serif-display text-2xl text-white">
                        {promo.title}
                      </h3>
                      <p className="text-xs text-white/75 max-w-xl">
                        {promo.description}
                      </p>
                      <p className="text-[11px] text-[#C6A875] flex items-center gap-1.5 pt-1">
                        <Calendar className="w-3 h-3" />
                        Valid {promo.start_date} – {promo.end_date}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openBookingFlow}
                      className="rounded-full bg-[#F8F7F4] text-[#202020] px-5 py-2.5 text-xs font-semibold hover:bg-[#EAE5DC] transition shrink-0 self-start sm:self-center"
                    >
                      Book with Offer
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* E. Google Maps Reviews Integration */}
          <div className="bg-white rounded-3xl border border-[#EAE5DC] p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-[#C6A875] font-semibold">
                  Guest Impressions
                </p>
                <h2 className="font-serif-display text-2xl text-[#202020]">
                  Google Maps Reviews
                </h2>
              </div>
              {reviewsData && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F8F7F4] border border-[#EAE5DC] px-3 py-1 text-[11px] text-[#202020]/70">
                  <Info className="w-3.5 h-3.5 text-[#C6A875]" />
                  {reviewsData.mode === "live_google_places"
                    ? "Powered by Google"
                    : "Demo Preview (Places API Key Optional)"}
                </span>
              )}
            </div>

            {loadingReviews ? (
              <div className="space-y-3">
                {[0, 1].map((i) => (
                  <div
                    key={i}
                    className="h-24 rounded-2xl bg-[#EAE5DC]/50 animate-pulse"
                  />
                ))}
              </div>
            ) : !reviewsData || reviewsData.reviews.length === 0 ? (
              <p className="text-sm text-[#202020]/60">
                No public Google Maps reviews are available for this venue yet.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {reviewsData.reviews.map((rev) => (
                    <div
                      key={rev.review_id}
                      className="rounded-2xl bg-[#F8F7F4] border border-[#EAE5DC] p-5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-[#202020]">
                          {rev.author_name}
                        </span>
                        <span className="flex items-center gap-1 text-xs font-medium text-[#202020]">
                          <Star className="w-3.5 h-3.5 fill-[#C6A875] text-[#C6A875]" />
                          {rev.rating}.0
                        </span>
                      </div>
                      <p className="text-xs text-[#202020]/75 leading-relaxed">
                        &ldquo;{rev.comment}&rdquo;
                      </p>
                      <p className="text-[11px] text-[#202020]/45">
                        {rev.review_date}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-[#202020]/50 pt-1">
                  {reviewsData.attribution}
                </p>
              </>
            )}
          </div>
        </div>

        {/* Right 4 Columns: Sticky Booking CTA + Operating Hours & Contact */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="sticky top-24 space-y-6">
            {/* F. Prominent Book Now Card */}
            <div
              id="book-cta"
              className="bg-white rounded-3xl border border-[#EAE5DC] p-6 shadow-[0_14px_40px_rgba(32,32,32,0.06)] space-y-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-[#C6A875] font-semibold">
                    Instant Availability
                  </p>
                  <h3 className="font-serif-display text-2xl text-[#202020]">
                    Reserve Your Visit
                  </h3>
                </div>
                <Award className="w-6 h-6 text-[#C6A875]" />
              </div>

              <p className="text-xs text-[#202020]/65 leading-relaxed">
                Select your preferred service, date, and open time slot. Privacy
                protected — no card or ID required.
              </p>

              <button
                type="button"
                onClick={openBookingFlow}
                className="w-full rounded-full bg-[#202020] text-[#F8F7F4] py-4 px-6 text-sm font-semibold hover:bg-[#333333] active:scale-[0.98] transition shadow-md flex items-center justify-center gap-2"
              >
                <Calendar className="w-4 h-4 text-[#C6A875]" />
                <span>Book Now</span>
              </button>

              <div className="pt-3 border-t border-[#EAE5DC] flex items-center justify-between text-xs text-[#202020]/65">
                <span className="flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-[#C6A875]" />
                  {shop.performance.confirmed_or_completed} confirmed visits
                </span>
                <span>Guest mode supported</span>
              </div>
            </div>

            {/* Operating Hours & Contact */}
            <div className="bg-white rounded-3xl border border-[#EAE5DC] p-6 space-y-4">
              <h3 className="font-serif-display text-xl text-[#202020]">
                Hours & Concierge
              </h3>

              <div className="text-xs text-[#202020]/75 flex items-start gap-2.5 pb-3 border-b border-[#EAE5DC]">
                <Phone className="w-4 h-4 text-[#C6A875] shrink-0 mt-0.5" />
                <span>{shop.contact_information}</span>
              </div>

              <div className="space-y-2 text-xs">
                {DAY_LABELS.map(({ key, label }) => {
                  const day = shop.operating_hours[key];
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between text-[#202020]/75"
                    >
                      <span>{label}</span>
                      <span className="font-medium text-[#202020]">
                        {day?.closed
                          ? "Closed"
                          : `${day?.open || "09:00"} – ${day?.close || "20:00"}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>
      </section>

      {/* Mobile Floating Book Now Button */}
      <div className="lg:hidden fixed bottom-16 inset-x-4 z-30">
        <button
          type="button"
          onClick={openBookingFlow}
          className="w-full rounded-full bg-[#202020] text-[#F8F7F4] py-3.5 px-6 text-sm font-semibold shadow-2xl border border-white/15 flex items-center justify-center gap-2 active:scale-[0.98] transition"
        >
          <Calendar className="w-4 h-4 text-[#C6A875]" />
          <span>Book Now — {shop.shop_name}</span>
        </button>
      </div>

      {/* Lightbox Image Modal */}
      <AnimatePresence>
        {lightboxOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
            onClick={() => setLightboxOpen(false)}
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close lightbox"
              className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={shop.gallery_images[activePhotoIdx] || shop.cover_image}
              alt={shop.shop_name}
              onClick={(e) => e.stopPropagation()}
              className="max-w-5xl max-h-[85vh] rounded-2xl object-contain"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Booking Workflow Modal (Rendered ONLY after Book Now click) */}
      <BookingModal
        shop={shop}
        open={bookingOpen}
        onClose={() => setBookingOpen(false)}
      />
    </div>
  );
}
