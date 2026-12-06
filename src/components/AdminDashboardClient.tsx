"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  BarChart3,
  CalendarCheck,
  Check,
  Clock,
  Edit3,
  Lock,
  LogOut,
  Plus,
  Search,
  Sparkles,
  Store,
  Trash2,
  Unlock,
  Upload,
  X,
} from "lucide-react";
import {
  BOOKING_STATUSES,
  CATEGORIES,
  DAY_LABELS,
  DEFAULT_OPERATING_HOURS,
  type OperatingHours,
} from "@/lib/constants";
import { useApp } from "./AppProviders";

type AdminTab = "analytics" | "shops" | "promotions" | "bookings";

interface AnalyticsData {
  summary: {
    totalShops: number;
    activeShops: number;
    totalBookings: number;
    activePromotions: number;
    expiredPromotions: number;
    statusBreakdown: Record<string, number>;
  };
  popularShops: Array<{
    shop_id: string;
    shop_name: string;
    category: string;
    rating: number;
    is_active: boolean;
    bookings: number;
  }>;
  trends: Array<{ date: string; count: number }>;
}

interface AdminShop {
  shop_id: string;
  slug: string;
  shop_name: string;
  short_description: string;
  description: string;
  category: string;
  location: string;
  contact_information: string;
  operating_hours: OperatingHours;
  cover_image: string;
  gallery_images: string[];
  introduction_video: string;
  google_place_id: string;
  rating: number;
  is_featured: boolean;
  is_active: boolean;
  total_bookings: number;
  services: Array<{
    service_id: string;
    service_name: string;
    description: string;
    duration: number;
    price: number;
  }>;
}

interface AdminPromo {
  promotion_id: string;
  shop_id: string;
  shop_name: string;
  title: string;
  description: string;
  discount: string;
  banner_image: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  is_expired: boolean;
}

interface AdminBooking {
  booking_id: string;
  booking_code: string;
  shop_id: string;
  shop_name: string;
  service_name: string;
  customer_name: string;
  customer_contact: string;
  booking_date: string;
  booking_time: string;
  booking_status: string;
  promotion_applied: string;
  created_at: string;
}

interface SlotItem {
  time: string;
  available: boolean;
  reason?: string;
}

export function AdminDashboardClient({ adminName }: { adminName: string }) {
  const router = useRouter();
  const { logout, playSound, notify } = useApp();

  const [tab, setTab] = useState<AdminTab>("analytics");
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [shops, setShops] = useState<AdminShop[]>([]);
  const [promotions, setPromotions] = useState<AdminPromo[]>([]);
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [loading, setLoading] = useState(true);

  // Booking search & filter
  const [bookingSearch, setBookingSearch] = useState("");
  const [bookingStatusFilter, setBookingStatusFilter] = useState("All");

  // Slot Manager state
  const [slotShopId, setSlotShopId] = useState("");
  const [slotDate, setSlotDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [slotsList, setSlotsList] = useState<SlotItem[]>([]);
  const [slotDayClosed, setSlotDayClosed] = useState(false);

  // Add/Edit Shop Modal state
  const [shopModalOpen, setShopModalOpen] = useState(false);
  const [editingShop, setEditingShop] = useState<AdminShop | null>(null);
  const [shopForm, setShopForm] = useState({
    shop_name: "",
    short_description: "",
    description: "",
    category: CATEGORIES[0] as string,
    location: "",
    contact_information: "",
    cover_image: "/images/shops/hero-atelier.jpg",
    introduction_video: "",
    google_place_id: "",
    is_featured: false,
    is_active: true,
    operating_hours: DEFAULT_OPERATING_HOURS,
    initial_service_name: "",
    initial_service_price: "85",
    initial_service_duration: "60",
  });
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Promotion Form state
  const [promoModalOpen, setPromoModalOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState<AdminPromo | null>(null);
  const [promoForm, setPromoForm] = useState({
    shop_id: "",
    title: "",
    description: "",
    discount: "15% OFF",
    banner_image: "",
    start_date: new Date().toISOString().slice(0, 10),
    end_date: (() => {
      const d = new Date();
      d.setDate(d.getDate() + 30);
      return d.toISOString().slice(0, 10);
    })(),
  });

  const handleAuthFail = useCallback(
    (status: number) => {
      if (status === 401 || status === 403) {
        router.push("/admin/login");
        return true;
      }
      return false;
    },
    [router]
  );

  const loadAllData = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, sRes, pRes, bRes] = await Promise.all([
        fetch("/api/admin/analytics", { cache: "no-store" }),
        fetch("/api/admin/shops", { cache: "no-store" }),
        fetch("/api/admin/promotions", { cache: "no-store" }),
        fetch(
          `/api/admin/bookings?status=${encodeURIComponent(
            bookingStatusFilter
          )}&q=${encodeURIComponent(bookingSearch)}`,
          { cache: "no-store" }
        ),
      ]);

      if (
        handleAuthFail(aRes.status) ||
        handleAuthFail(sRes.status) ||
        handleAuthFail(pRes.status) ||
        handleAuthFail(bRes.status)
      ) {
        return;
      }

      if (aRes.ok) setAnalytics((await aRes.json()) as AnalyticsData);
      if (sRes.ok) {
        const sData = (await sRes.json()) as { shops: AdminShop[] };
        setShops(sData.shops);
        if (!slotShopId && sData.shops[0]) setSlotShopId(sData.shops[0].shop_id);
        if (!promoForm.shop_id && sData.shops[0]) {
          setPromoForm((f) => ({ ...f, shop_id: sData.shops[0].shop_id }));
        }
      }
      if (pRes.ok) {
        const pData = (await pRes.json()) as { promotions: AdminPromo[] };
        setPromotions(pData.promotions);
      }
      if (bRes.ok) {
        const bData = (await bRes.json()) as { bookings: AdminBooking[] };
        setBookings(bData.bookings);
      }
    } finally {
      setLoading(false);
    }
  }, [bookingSearch, bookingStatusFilter, handleAuthFail, promoForm.shop_id, slotShopId]);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);

  const loadAdminSlots = useCallback(async () => {
    if (!slotShopId || !slotDate) return;
    const res = await fetch(
      `/api/admin/slots?shopId=${encodeURIComponent(
        slotShopId
      )}&date=${encodeURIComponent(slotDate)}`,
      { cache: "no-store" }
    );
    if (res.ok) {
      const data = (await res.json()) as {
        closed: boolean;
        slots: SlotItem[];
      };
      setSlotDayClosed(data.closed);
      setSlotsList(data.slots);
    }
  }, [slotDate, slotShopId]);

  useEffect(() => {
    if (tab === "bookings") {
      void loadAdminSlots();
    }
  }, [tab, loadAdminSlots]);

  const uploadFile = async (
    file: File,
    onDone: (url: string) => void
  ) => {
    setUploadingMedia(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        notify(data.error || "Upload failed.", "warning");
        return;
      }
      onDone(data.url);
      notify("Media uploaded successfully.", "success");
    } finally {
      setUploadingMedia(false);
    }
  };

  const openCreateShop = () => {
    setEditingShop(null);
    setShopForm({
      shop_name: "",
      short_description: "",
      description: "",
      category: CATEGORIES[0],
      location: "",
      contact_information: "",
      cover_image: "/images/shops/hero-atelier.jpg",
      introduction_video: "",
      google_place_id: "",
      is_featured: false,
      is_active: true,
      operating_hours: DEFAULT_OPERATING_HOURS,
      initial_service_name: "Signature Experience",
      initial_service_price: "95",
      initial_service_duration: "60",
    });
    setShopModalOpen(true);
  };

  const openEditShop = (s: AdminShop) => {
    setEditingShop(s);
    setShopForm({
      shop_name: s.shop_name,
      short_description: s.short_description,
      description: s.description,
      category: s.category,
      location: s.location,
      contact_information: s.contact_information,
      cover_image: s.cover_image,
      introduction_video: s.introduction_video,
      google_place_id: s.google_place_id,
      is_featured: s.is_featured,
      is_active: s.is_active,
      operating_hours: s.operating_hours,
      initial_service_name: "",
      initial_service_price: "85",
      initial_service_duration: "60",
    });
    setShopModalOpen(true);
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    playSound("click");

    if (editingShop) {
      const res = await fetch(`/api/admin/shops/${editingShop.shop_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shop_name: shopForm.shop_name,
          short_description: shopForm.short_description,
          description: shopForm.description,
          category: shopForm.category,
          location: shopForm.location,
          contact_information: shopForm.contact_information,
          cover_image: shopForm.cover_image,
          gallery_images: Array.from(
            new Set([shopForm.cover_image, ...(editingShop.gallery_images || [])])
          ),
          introduction_video: shopForm.introduction_video,
          google_place_id: shopForm.google_place_id,
          is_featured: shopForm.is_featured,
          is_active: shopForm.is_active,
          operating_hours: shopForm.operating_hours,
        }),
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        notify(d.error || "Failed to update shop.", "warning");
        return;
      }
      notify("Shop updated.", "success");
    } else {
      const services = shopForm.initial_service_name.trim()
        ? [
            {
              service_name: shopForm.initial_service_name.trim(),
              description: "Curated signature appointment.",
              duration: Number(shopForm.initial_service_duration) || 60,
              price: Number(shopForm.initial_service_price) || 85,
            },
          ]
        : [];
      const res = await fetch("/api/admin/shops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shop_name: shopForm.shop_name,
          short_description: shopForm.short_description,
          description: shopForm.description,
          category: shopForm.category,
          location: shopForm.location,
          contact_information: shopForm.contact_information,
          cover_image: shopForm.cover_image,
          gallery_images: [shopForm.cover_image],
          introduction_video: shopForm.introduction_video,
          google_place_id: shopForm.google_place_id,
          is_featured: shopForm.is_featured,
          is_active: shopForm.is_active,
          operating_hours: shopForm.operating_hours,
          services,
        }),
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        notify(d.error || "Failed to create shop.", "warning");
        return;
      }
      notify("New shop created!", "success");
    }

    setShopModalOpen(false);
    await loadAllData();
  };

  const handleToggleShopActive = async (s: AdminShop) => {
    playSound("pop");
    await fetch(`/api/admin/shops/${s.shop_id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !s.is_active }),
    });
    notify(
      `${s.shop_name} ${s.is_active ? "deactivated" : "activated"}.`,
      "info"
    );
    await loadAllData();
  };

  const handleDeleteShop = async (s: AdminShop) => {
    if (!confirm(`Delete "${s.shop_name}" and all associated data?`)) return;
    await fetch(`/api/admin/shops/${s.shop_id}`, { method: "DELETE" });
    notify(`${s.shop_name} deleted.`, "info");
    await loadAllData();
  };

  const handleSavePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    playSound("click");
    const url = editingPromo
      ? `/api/admin/promotions/${editingPromo.promotion_id}`
      : "/api/admin/promotions";
    const method = editingPromo ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(promoForm),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify(data.error || "Failed to save promotion.", "warning");
      return;
    }
    notify(editingPromo ? "Promotion updated." : "Promotion created!", "success");
    setPromoModalOpen(false);
    setEditingPromo(null);
    await loadAllData();
  };

  const handlePurgeExpiredPromos = async () => {
    playSound("click");
    const res = await fetch("/api/admin/promotions?expired=true", {
      method: "DELETE",
    });
    if (res.ok) {
      const data = (await res.json()) as { deletedCount: number };
      notify(`Removed ${data.deletedCount} expired promotion(s).`, "success");
      await loadAllData();
    }
  };

  const handleBookingStatusChange = async (bookingId: string, status: string) => {
    playSound("pop");
    const res = await fetch(`/api/admin/bookings/${bookingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      notify(`Booking updated to ${status}.`, "success");
      await loadAllData();
      await loadAdminSlots();
    }
  };

  const handleToggleSlotBlock = async (slot: SlotItem) => {
    if (!slotShopId || !slotDate) return;
    playSound("click");
    if (slot.reason === "blocked") {
      await fetch(
        `/api/admin/slots?shopId=${encodeURIComponent(
          slotShopId
        )}&date=${encodeURIComponent(slotDate)}&time=${encodeURIComponent(
          slot.time
        )}`,
        { method: "DELETE" }
      );
      notify(`Unblocked ${slot.time}.`, "info");
    } else if (slot.available) {
      await fetch("/api/admin/slots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: slotShopId,
          date: slotDate,
          time: slot.time,
        }),
      });
      notify(`Blocked ${slot.time}.`, "info");
    }
    await loadAdminSlots();
  };

  const maxTrendCount = Math.max(
    1,
    ...(analytics?.trends.map((t) => t.count) ?? [1])
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
        {/* Modern Sidebar Navigation */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="bg-white rounded-3xl border border-[#EAE5DC] p-5 space-y-5 lg:sticky lg:top-24">
            <div className="pb-4 border-b border-[#EAE5DC]">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#C6A875] font-semibold">
                Admin Console
              </p>
              <h1 className="font-serif-display text-2xl text-[#202020] mt-0.5">
                {adminName}
              </h1>
            </div>

            <nav className="flex lg:flex-col gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: "analytics", label: "Analytics", icon: BarChart3 },
                  { id: "shops", label: "Shops & Media", icon: Store },
                  { id: "promotions", label: "Promotions", icon: Sparkles },
                  {
                    id: "bookings",
                    label: "Bookings & Slots",
                    icon: CalendarCheck,
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      playSound("pop");
                    }}
                    className={`flex items-center gap-3 px-4 py-2.5 rounded-2xl text-xs font-semibold whitespace-nowrap transition ${
                      active
                        ? "bg-[#202020] text-[#F8F7F4]"
                        : "text-[#202020]/70 hover:bg-[#F8F7F4] hover:text-[#202020]"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 ${
                        active ? "text-[#C6A875]" : "text-[#202020]/50"
                      }`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="pt-4 border-t border-[#EAE5DC] hidden lg:block">
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  router.push("/admin/login");
                }}
                className="w-full flex items-center justify-center gap-2 rounded-full border border-[#EAE5DC] py-2.5 text-xs font-medium text-[#202020]/75 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="lg:col-span-9 space-y-6">
          {loading && !analytics ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-28 rounded-3xl bg-[#EAE5DC]/60 animate-pulse"
                />
              ))}
            </div>
          ) : null}

          {/* TAB 1: ANALYTICS */}
          {tab === "analytics" && analytics && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-white rounded-3xl border border-[#EAE5DC] p-5">
                  <p className="text-[11px] uppercase tracking-wider text-[#202020]/50">
                    Registered Shops
                  </p>
                  <p className="font-serif-display text-3xl text-[#202020] mt-1">
                    {analytics.summary.totalShops}
                  </p>
                  <p className="text-[11px] text-emerald-700 mt-1">
                    {analytics.summary.activeShops} active
                  </p>
                </div>
                <div className="bg-white rounded-3xl border border-[#EAE5DC] p-5">
                  <p className="text-[11px] uppercase tracking-wider text-[#202020]/50">
                    Total Bookings
                  </p>
                  <p className="font-serif-display text-3xl text-[#202020] mt-1">
                    {analytics.summary.totalBookings}
                  </p>
                  <p className="text-[11px] text-[#202020]/55 mt-1">
                    {analytics.summary.statusBreakdown.Pending || 0} pending
                  </p>
                </div>
                <div className="bg-white rounded-3xl border border-[#EAE5DC] p-5">
                  <p className="text-[11px] uppercase tracking-wider text-[#202020]/50">
                    Active Promos
                  </p>
                  <p className="font-serif-display text-3xl text-[#202020] mt-1">
                    {analytics.summary.activePromotions}
                  </p>
                  <p className="text-[11px] text-[#9c7e4c] mt-1">
                    {analytics.summary.expiredPromotions} expired
                  </p>
                </div>
                <div className="bg-white rounded-3xl border border-[#EAE5DC] p-5">
                  <p className="text-[11px] uppercase tracking-wider text-[#202020]/50">
                    Confirmed & Done
                  </p>
                  <p className="font-serif-display text-3xl text-[#202020] mt-1">
                    {(analytics.summary.statusBreakdown.Confirmed || 0) +
                      (analytics.summary.statusBreakdown.Completed || 0)}
                  </p>
                  <p className="text-[11px] text-[#202020]/55 mt-1">
                    Verified visits
                  </p>
                </div>
              </div>

              {/* Booking Trends Chart */}
              <div className="bg-white rounded-3xl border border-[#EAE5DC] p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-[#C6A875] font-semibold">
                      Volume
                    </p>
                    <h2 className="font-serif-display text-2xl text-[#202020]">
                      Booking Trends by Date
                    </h2>
                  </div>
                </div>

                <div className="h-52 flex items-end gap-3 pt-4 border-b border-[#EAE5DC] pb-2 overflow-x-auto">
                  {analytics.trends.map((t) => {
                    const heightPct = Math.max(
                      12,
                      Math.round((t.count / maxTrendCount) * 100)
                    );
                    return (
                      <div
                        key={t.date}
                        className="flex-1 min-w-[44px] flex flex-col items-center gap-2"
                      >
                        <span className="text-[11px] font-semibold text-[#202020]">
                          {t.count}
                        </span>
                        <div className="w-full max-w-[36px] h-32 flex items-end">
                          <div
                            style={{ height: `${heightPct}%` }}
                            className="w-full rounded-t-xl bg-gradient-to-t from-[#202020] to-[#C6A875] transition-all duration-500"
                          />
                        </div>
                        <span className="text-[10px] text-[#202020]/55 font-mono">
                          {t.date.slice(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Popular Shops Table */}
              <div className="bg-white rounded-3xl border border-[#EAE5DC] p-6 space-y-4">
                <h2 className="font-serif-display text-2xl text-[#202020]">
                  Popular Shops Leaderboard
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#EAE5DC] text-[#202020]/50 uppercase tracking-wider">
                        <th className="py-2.5">Shop</th>
                        <th className="py-2.5">Category</th>
                        <th className="py-2.5">Rating</th>
                        <th className="py-2.5">Bookings</th>
                        <th className="py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAE5DC]/60">
                      {analytics.popularShops.map((s) => (
                        <tr key={s.shop_id}>
                          <td className="py-3 font-semibold text-[#202020]">
                            {s.shop_name}
                          </td>
                          <td className="py-3 text-[#202020]/70">{s.category}</td>
                          <td className="py-3">{s.rating.toFixed(1)}</td>
                          <td className="py-3 font-semibold">{s.bookings}</td>
                          <td className="py-3">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                                s.is_active
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-stone-100 text-stone-600"
                              }`}
                            >
                              {s.is_active ? "Active" : "Inactive"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 2: SHOPS & MEDIA MANAGEMENT */}
          {tab === "shops" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif-display text-3xl text-[#202020]">
                    Shop Management
                  </h2>
                  <p className="text-xs text-[#202020]/60">
                    Add venues, upload photography & intro videos, configure
                    hours, and toggle visibility.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateShop}
                  className="inline-flex items-center gap-2 rounded-full bg-[#202020] text-[#F8F7F4] px-5 py-2.5 text-xs font-semibold hover:bg-[#333]"
                >
                  <Plus className="w-4 h-4 text-[#C6A875]" />
                  Add New Shop
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {shops.map((s) => (
                  <div
                    key={s.shop_id}
                    className="bg-white rounded-3xl border border-[#EAE5DC] overflow-hidden flex flex-col"
                  >
                    <div className="relative h-40 bg-[#EAE5DC]">
                      <img
                        src={s.cover_image}
                        alt={s.shop_name}
                        className="w-full h-full object-cover"
                      />
                      <span
                        className={`absolute top-3 right-3 px-3 py-1 rounded-full text-[11px] font-semibold ${
                          s.is_active
                            ? "bg-emerald-900/85 text-white"
                            : "bg-stone-800/85 text-stone-200"
                        }`}
                      >
                        {s.is_active ? "Active" : "Deactivated"}
                      </span>
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-[#9c7e4c] font-semibold">
                          {s.category} • {s.location}
                        </p>
                        <h3 className="font-serif-display text-xl text-[#202020] mt-0.5">
                          {s.shop_name}
                        </h3>
                        <p className="text-xs text-[#202020]/65 mt-1 line-clamp-2">
                          {s.short_description}
                        </p>
                        <p className="text-[11px] text-[#202020]/50 mt-2">
                          {s.services.length} services • {s.total_bookings}{" "}
                          bookings
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#EAE5DC]">
                        <button
                          type="button"
                          onClick={() => openEditShop(s)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#EAE5DC] px-3.5 py-1.5 text-xs font-medium hover:bg-[#F8F7F4]"
                        >
                          <Edit3 className="w-3 h-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleShopActive(s)}
                          className="rounded-full border border-[#EAE5DC] px-3.5 py-1.5 text-xs font-medium hover:bg-[#F8F7F4]"
                        >
                          {s.is_active ? "Deactivate" : "Activate"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteShop(s)}
                          className="ml-auto inline-flex items-center gap-1 rounded-full border border-rose-200 text-rose-700 px-3 py-1.5 text-xs font-medium hover:bg-rose-50"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* TAB 3: PROMOTION MANAGEMENT */}
          {tab === "promotions" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif-display text-3xl text-[#202020]">
                    Promotion Management
                  </h2>
                  <p className="text-xs text-[#202020]/60">
                    Launch seasonal privileges, upload banners, and clear
                    expired offers.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePurgeExpiredPromos}
                    className="rounded-full border border-[#EAE5DC] bg-white px-4 py-2.5 text-xs font-medium text-[#202020] hover:bg-[#EAE5DC]/50"
                  >
                    Remove Expired
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPromo(null);
                      setPromoForm((f) => ({
                        ...f,
                        shop_id: shops[0]?.shop_id || "",
                        title: "",
                        description: "",
                        discount: "15% OFF",
                        banner_image: "",
                      }));
                      setPromoModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#202020] text-[#F8F7F4] px-5 py-2.5 text-xs font-semibold hover:bg-[#333]"
                  >
                    <Plus className="w-4 h-4 text-[#C6A875]" />
                    New Promotion
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {promotions.map((p) => (
                  <div
                    key={p.promotion_id}
                    className="bg-white rounded-3xl border border-[#EAE5DC] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="bg-[#C6A875] text-[#202020] px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                          {p.discount}
                        </span>
                        <span className="text-xs font-medium text-[#202020]/60">
                          {p.shop_name}
                        </span>
                        {p.is_expired && (
                          <span className="bg-rose-100 text-rose-700 px-2.5 py-0.5 rounded-full text-[10px] font-semibold">
                            Expired
                          </span>
                        )}
                      </div>
                      <h3 className="font-serif-display text-xl text-[#202020]">
                        {p.title}
                      </h3>
                      <p className="text-xs text-[#202020]/65">
                        {p.description}
                      </p>
                      <p className="text-[11px] text-[#202020]/50">
                        Validity: {p.start_date} → {p.end_date}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPromo(p);
                          setPromoForm({
                            shop_id: p.shop_id,
                            title: p.title,
                            description: p.description,
                            discount: p.discount,
                            banner_image: p.banner_image,
                            start_date: p.start_date,
                            end_date: p.end_date,
                          });
                          setPromoModalOpen(true);
                        }}
                        className="rounded-full border border-[#EAE5DC] px-3.5 py-1.5 text-xs font-medium hover:bg-[#F8F7F4]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(
                            `/api/admin/promotions/${p.promotion_id}`,
                            { method: "DELETE" }
                          );
                          notify("Promotion deleted.", "info");
                          await loadAllData();
                        }}
                        className="rounded-full border border-rose-200 text-rose-700 px-3.5 py-1.5 text-xs font-medium hover:bg-rose-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* TAB 4: BOOKINGS & TIME SLOT MANAGEMENT */}
          {tab === "bookings" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              <div className="bg-white rounded-3xl border border-[#EAE5DC] p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="font-serif-display text-2xl text-[#202020]">
                    Booking Management
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center bg-[#F8F7F4] border border-[#EAE5DC] rounded-full px-3.5 py-1.5">
                      <Search className="w-3.5 h-3.5 text-[#202020]/45 mr-2" />
                      <input
                        type="text"
                        value={bookingSearch}
                        onChange={(e) => setBookingSearch(e.target.value)}
                        placeholder="Search ID, guest, shop..."
                        className="bg-transparent text-xs focus:outline-none w-40"
                      />
                    </div>
                    <select
                      value={bookingStatusFilter}
                      onChange={(e) => setBookingStatusFilter(e.target.value)}
                      className="rounded-full bg-[#F8F7F4] border border-[#EAE5DC] px-3.5 py-1.5 text-xs focus:outline-none"
                    >
                      <option value="All">All Statuses</option>
                      {BOOKING_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#EAE5DC] text-[#202020]/50 uppercase tracking-wider">
                        <th className="py-2.5">Code</th>
                        <th className="py-2.5">Shop & Service</th>
                        <th className="py-2.5">Guest</th>
                        <th className="py-2.5">Date & Time</th>
                        <th className="py-2.5">Status</th>
                        <th className="py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAE5DC]/70">
                      {bookings.map((b) => (
                        <tr key={b.booking_id}>
                          <td className="py-3 font-mono font-bold text-[#202020]">
                            {b.booking_code}
                          </td>
                          <td className="py-3">
                            <p className="font-semibold text-[#202020]">
                              {b.shop_name}
                            </p>
                            <p className="text-[11px] text-[#202020]/55">
                              {b.service_name}
                            </p>
                          </td>
                          <td className="py-3">
                            <p className="font-medium">{b.customer_name}</p>
                            {b.customer_contact && (
                              <p className="text-[11px] text-[#202020]/50">
                                {b.customer_contact}
                              </p>
                            )}
                          </td>
                          <td className="py-3 whitespace-nowrap">
                            {b.booking_date} • {b.booking_time}
                          </td>
                          <td className="py-3">
                            <span className="rounded-full bg-[#EAE5DC] px-2.5 py-1 text-[11px] font-semibold">
                              {b.booking_status}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex flex-wrap justify-end gap-1">
                              {b.booking_status === "Pending" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleBookingStatusChange(
                                        b.booking_id,
                                        "Confirmed"
                                      )
                                    }
                                    className="rounded-full bg-emerald-700 text-white px-2.5 py-1 text-[11px] hover:bg-emerald-800"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleBookingStatusChange(
                                        b.booking_id,
                                        "Rejected"
                                      )
                                    }
                                    className="rounded-full bg-rose-700 text-white px-2.5 py-1 text-[11px] hover:bg-rose-800"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              {b.booking_status === "Confirmed" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleBookingStatusChange(
                                        b.booking_id,
                                        "Completed"
                                      )
                                    }
                                    className="rounded-full bg-[#202020] text-white px-2.5 py-1 text-[11px]"
                                  >
                                    Complete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleBookingStatusChange(
                                        b.booking_id,
                                        "Cancelled"
                                      )
                                    }
                                    className="rounded-full border border-rose-200 text-rose-700 px-2.5 py-1 text-[11px]"
                                  >
                                    Cancel
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Manage Available Time Slots */}
              <div className="bg-white rounded-3xl border border-[#EAE5DC] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-serif-display text-2xl text-[#202020]">
                      Manage Available Time Slots
                    </h3>
                    <p className="text-xs text-[#202020]/60">
                      Click an open slot to block it from customer bookings, or
                      unblock reserved slots.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={slotShopId}
                      onChange={(e) => setSlotShopId(e.target.value)}
                      className="rounded-full bg-[#F8F7F4] border border-[#EAE5DC] px-3.5 py-2 text-xs"
                    >
                      {shops.map((s) => (
                        <option key={s.shop_id} value={s.shop_id}>
                          {s.shop_name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={slotDate}
                      onChange={(e) => setSlotDate(e.target.value)}
                      className="rounded-full bg-[#F8F7F4] border border-[#EAE5DC] px-3.5 py-2 text-xs"
                    />
                  </div>
                </div>

                {slotDayClosed ? (
                  <p className="text-xs text-[#202020]/60">
                    Selected venue is closed on this date.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                    {slotsList.map((sl) => (
                      <button
                        key={sl.time}
                        type="button"
                        disabled={sl.reason === "booked" || sl.reason === "past"}
                        onClick={() => void handleToggleSlotBlock(sl)}
                        className={`rounded-2xl py-2.5 px-3 text-xs font-medium border flex items-center justify-center gap-1.5 transition ${
                          sl.reason === "booked"
                            ? "bg-amber-50 border-amber-200 text-amber-800 cursor-not-allowed"
                            : sl.reason === "blocked"
                            ? "bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100"
                            : sl.reason === "past"
                            ? "bg-stone-100 border-stone-200 text-stone-400 cursor-not-allowed"
                            : "bg-[#F8F7F4] border-[#EAE5DC] text-[#202020] hover:border-[#202020]"
                        }`}
                      >
                        {sl.reason === "blocked" ? (
                          <Lock className="w-3 h-3" />
                        ) : sl.available ? (
                          <Unlock className="w-3 h-3 text-emerald-700" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        <span>{sl.time}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* Add / Edit Shop Modal */}
      {shopModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#202020]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#F8F7F4] rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-[#EAE5DC] shadow-2xl p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#EAE5DC]">
              <h3 className="font-serif-display text-2xl text-[#202020]">
                {editingShop ? `Edit ${editingShop.shop_name}` : "Add New Shop"}
              </h3>
              <button
                type="button"
                onClick={() => setShopModalOpen(false)}
                className="p-2 rounded-full hover:bg-[#EAE5DC]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveShop} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Shop Name *</label>
                  <input
                    required
                    value={shopForm.shop_name}
                    onChange={(e) =>
                      setShopForm((f) => ({ ...f, shop_name: e.target.value }))
                    }
                    className="w-full rounded-xl bg-white border border-[#EAE5DC] px-3.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Category *</label>
                  <select
                    value={shopForm.category}
                    onChange={(e) =>
                      setShopForm((f) => ({ ...f, category: e.target.value }))
                    }
                    className="w-full rounded-xl bg-white border border-[#EAE5DC] px-3.5 py-2"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">
                    General Location *
                  </label>
                  <input
                    required
                    value={shopForm.location}
                    onChange={(e) =>
                      setShopForm((f) => ({ ...f, location: e.target.value }))
                    }
                    className="w-full rounded-xl bg-white border border-[#EAE5DC] px-3.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">
                    Contact Info
                  </label>
                  <input
                    value={shopForm.contact_information}
                    onChange={(e) =>
                      setShopForm((f) => ({
                        ...f,
                        contact_information: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl bg-white border border-[#EAE5DC] px-3.5 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">
                  Short Card Description *
                </label>
                <input
                  required
                  value={shopForm.short_description}
                  onChange={(e) =>
                    setShopForm((f) => ({
                      ...f,
                      short_description: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl bg-white border border-[#EAE5DC] px-3.5 py-2"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">
                  Full Editorial Description
                </label>
                <textarea
                  rows={3}
                  value={shopForm.description}
                  onChange={(e) =>
                    setShopForm((f) => ({ ...f, description: e.target.value }))
                  }
                  className="w-full rounded-xl bg-white border border-[#EAE5DC] px-3.5 py-2"
                />
              </div>

              {/* Media Upload Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white rounded-2xl border border-[#EAE5DC] p-4">
                <div>
                  <label className="block font-medium mb-1.5">
                    Cover Image
                  </label>
                  <input
                    value={shopForm.cover_image}
                    onChange={(e) =>
                      setShopForm((f) => ({ ...f, cover_image: e.target.value }))
                    }
                    className="w-full rounded-xl bg-[#F8F7F4] border border-[#EAE5DC] px-3 py-1.5 mb-2"
                  />
                  <label className="inline-flex items-center gap-1.5 rounded-full bg-[#EAE5DC] px-3 py-1.5 cursor-pointer hover:bg-[#ded7cb]">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingMedia ? "Uploading..." : "Upload Image"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          void uploadFile(file, (url) =>
                            setShopForm((f) => ({ ...f, cover_image: url }))
                          );
                        }
                      }}
                    />
                  </label>
                </div>

                <div>
                  <label className="block font-medium mb-1.5">
                    Introduction Video (.mp4 / .webm)
                  </label>
                  <input
                    value={shopForm.introduction_video}
                    onChange={(e) =>
                      setShopForm((f) => ({
                        ...f,
                        introduction_video: e.target.value,
                      }))
                    }
                    placeholder="/videos/restaurant-intro.mp4"
                    className="w-full rounded-xl bg-[#F8F7F4] border border-[#EAE5DC] px-3 py-1.5 mb-2"
                  />
                  <label className="inline-flex items-center gap-1.5 rounded-full bg-[#EAE5DC] px-3 py-1.5 cursor-pointer hover:bg-[#ded7cb]">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingMedia ? "Uploading..." : "Upload Video"}</span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          void uploadFile(file, (url) =>
                            setShopForm((f) => ({
                              ...f,
                              introduction_video: url,
                            }))
                          );
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Operating Hours Editor */}
              <div className="bg-white rounded-2xl border border-[#EAE5DC] p-4 space-y-2">
                <p className="font-semibold">Operating Hours</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DAY_LABELS.map(({ key, label }) => {
                    const day = shopForm.operating_hours[key];
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-2 bg-[#F8F7F4] rounded-xl px-3 py-1.5"
                      >
                        <span className="w-20 font-medium">{label}</span>
                        <label className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={day.closed}
                            onChange={(e) =>
                              setShopForm((f) => ({
                                ...f,
                                operating_hours: {
                                  ...f.operating_hours,
                                  [key]: { ...day, closed: e.target.checked },
                                },
                              }))
                            }
                          />
                          <span>Closed</span>
                        </label>
                        {!day.closed && (
                          <div className="flex items-center gap-1">
                            <input
                              type="time"
                              value={day.open}
                              onChange={(e) =>
                                setShopForm((f) => ({
                                  ...f,
                                  operating_hours: {
                                    ...f.operating_hours,
                                    [key]: { ...day, open: e.target.value },
                                  },
                                }))
                              }
                              className="bg-white rounded px-1 py-0.5 border border-[#EAE5DC]"
                            />
                            <span>-</span>
                            <input
                              type="time"
                              value={day.close}
                              onChange={(e) =>
                                setShopForm((f) => ({
                                  ...f,
                                  operating_hours: {
                                    ...f.operating_hours,
                                    [key]: { ...day, close: e.target.value },
                                  },
                                }))
                              }
                              className="bg-white rounded px-1 py-0.5 border border-[#EAE5DC]"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {!editingShop && (
                <div className="bg-white rounded-2xl border border-[#EAE5DC] p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block font-medium mb-1">
                      Initial Service Name
                    </label>
                    <input
                      value={shopForm.initial_service_name}
                      onChange={(e) =>
                        setShopForm((f) => ({
                          ...f,
                          initial_service_name: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl bg-[#F8F7F4] border border-[#EAE5DC] px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">
                      Duration (min)
                    </label>
                    <input
                      type="number"
                      value={shopForm.initial_service_duration}
                      onChange={(e) =>
                        setShopForm((f) => ({
                          ...f,
                          initial_service_duration: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl bg-[#F8F7F4] border border-[#EAE5DC] px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Price ($)</label>
                    <input
                      type="number"
                      value={shopForm.initial_service_price}
                      onChange={(e) =>
                        setShopForm((f) => ({
                          ...f,
                          initial_service_price: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl bg-[#F8F7F4] border border-[#EAE5DC] px-3 py-1.5"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-5">
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={shopForm.is_featured}
                    onChange={(e) =>
                      setShopForm((f) => ({ ...f, is_featured: e.target.checked }))
                    }
                  />
                  Featured on Homepage
                </label>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={shopForm.is_active}
                    onChange={(e) =>
                      setShopForm((f) => ({ ...f, is_active: e.target.checked }))
                    }
                  />
                  Listing Active
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#EAE5DC]">
                <button
                  type="button"
                  onClick={() => setShopModalOpen(false)}
                  className="rounded-full border border-[#EAE5DC] px-5 py-2 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#202020] text-[#F8F7F4] px-6 py-2 font-semibold"
                >
                  <Check className="w-3.5 h-3.5 text-[#C6A875]" />
                  {editingShop ? "Save Changes" : "Create Shop"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Promotion Modal */}
      {promoModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#202020]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#F8F7F4] rounded-3xl max-w-lg w-full border border-[#EAE5DC] shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#EAE5DC]">
              <h3 className="font-serif-display text-2xl text-[#202020]">
                {editingPromo ? "Edit Promotion" : "Create Promotion"}
              </h3>
              <button
                type="button"
                onClick={() => setPromoModalOpen(false)}
                className="p-2 rounded-full hover:bg-[#EAE5DC]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePromo} className="space-y-3 text-xs">
              {!editingPromo && (
                <div>
                  <label className="block font-medium mb-1">Shop *</label>
                  <select
                    value={promoForm.shop_id}
                    onChange={(e) =>
                      setPromoForm((f) => ({ ...f, shop_id: e.target.value }))
                    }
                    className="w-full rounded-xl bg-white border border-[#EAE5DC] px-3.5 py-2"
                  >
                    {shops.map((s) => (
                      <option key={s.shop_id} value={s.shop_id}>
                        {s.shop_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-medium mb-1">
                  Promotion Title *
                </label>
                <input
                  required
                  value={promoForm.title}
                  onChange={(e) =>
                    setPromoForm((f) => ({ ...f, title: e.target.value }))
                  }
                  className="w-full rounded-xl bg-white border border-[#EAE5DC] px-3.5 py-2"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">
                  Discount Badge *
                </label>
                <input
                  required
                  value={promoForm.discount}
                  onChange={(e) =>
                    setPromoForm((f) => ({ ...f, discount: e.target.value }))
                  }
                  placeholder="20% OFF"
                  className="w-full rounded-xl bg-white border border-[#EAE5DC] px-3.5 py-2"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Description</label>
                <textarea
                  rows={2}
                  value={promoForm.description}
                  onChange={(e) =>
                    setPromoForm((f) => ({ ...f, description: e.target.value }))
                  }
                  className="w-full rounded-xl bg-white border border-[#EAE5DC] px-3.5 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={promoForm.start_date}
                    onChange={(e) =>
                      setPromoForm((f) => ({ ...f, start_date: e.target.value }))
                    }
                    className="w-full rounded-xl bg-white border border-[#EAE5DC] px-3.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">End Date *</label>
                  <input
                    type="date"
                    required
                    value={promoForm.end_date}
                    onChange={(e) =>
                      setPromoForm((f) => ({ ...f, end_date: e.target.value }))
                    }
                    className="w-full rounded-xl bg-white border border-[#EAE5DC] px-3.5 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">
                  Promotional Banner Image (optional)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    value={promoForm.banner_image}
                    onChange={(e) =>
                      setPromoForm((f) => ({
                        ...f,
                        banner_image: e.target.value,
                      }))
                    }
                    placeholder="Uses shop cover if blank"
                    className="flex-1 rounded-xl bg-white border border-[#EAE5DC] px-3 py-2"
                  />
                  <label className="inline-flex items-center gap-1 rounded-full bg-[#EAE5DC] px-3 py-2 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          void uploadFile(file, (url) =>
                            setPromoForm((f) => ({ ...f, banner_image: url }))
                          );
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#EAE5DC]">
                <button
                  type="button"
                  onClick={() => setPromoModalOpen(false)}
                  className="rounded-full border border-[#EAE5DC] px-5 py-2 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-[#202020] text-[#F8F7F4] px-6 py-2 font-semibold"
                >
                  Save Promotion
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
