"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  Calendar,
  MapPin,
  Printer,
  Receipt,
  Search,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/AppProviders";

interface BookingRow {
  booking_id: string;
  booking_code: string;
  shop_id: string;
  shop_name: string;
  shop_slug: string;
  shop_category: string;
  shop_location: string;
  service_name: string;
  service_duration: number;
  service_price: number;
  customer_name: string;
  booking_date: string;
  booking_time: string;
  booking_status: string;
  promotion_applied: string;
  notes: string;
  created_at: string;
}

function BookingsContent() {
  const searchParams = useSearchParams();
  const initialCode = searchParams.get("code") || "";
  const { user, playSound, notify } = useApp();

  const [lookupCode, setLookupCode] = useState(initialCode);
  const [lookedUpBooking, setLookedUpBooking] = useState<BookingRow | null>(
    null
  );
  const [lookupError, setLookupError] = useState("");
  const [sessionBookings, setSessionBookings] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAccountBookings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/bookings", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { bookings: BookingRow[] };
        setSessionBookings(data.bookings || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const lookupByCode = useCallback(async (codeToFind: string) => {
    const clean = codeToFind.trim().toUpperCase();
    if (!clean) return;
    setLookupError("");
    const res = await fetch(
      `/api/bookings?code=${encodeURIComponent(clean)}`,
      { cache: "no-store" }
    );
    const data = (await res.json()) as {
      booking?: BookingRow;
      error?: string;
    };
    if (!res.ok || !data.booking) {
      setLookedUpBooking(null);
      setLookupError(data.error || "Booking not found.");
    } else {
      setLookedUpBooking(data.booking);
    }
  }, []);

  useEffect(() => {
    void loadAccountBookings();
    if (initialCode) {
      void lookupByCode(initialCode);
    }
  }, [initialCode, loadAccountBookings, lookupByCode]);

  const handleCancel = async (code: string) => {
    playSound("click");
    const res = await fetch(
      `/api/bookings/${encodeURIComponent(code)}/cancel`,
      { method: "POST" }
    );
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify(data.error || "Unable to cancel booking.", "warning");
      return;
    }
    notify(`Reservation ${code} cancelled.`, "info");
    await loadAccountBookings();
    if (lookedUpBooking?.booking_code === code) {
      await lookupByCode(code);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-[#C6A875] font-semibold">
          Digital Receipts • {user?.displayName || "Account"}
        </p>
        <h1 className="font-serif-display text-4xl text-[#202020]">
          Your Reservations
        </h1>
        <p className="text-sm text-[#202020]/65 max-w-xl">
          Bookings shown below belong exclusively to your signed-in account.
          You can also verify a Booking ID directly.
        </p>
      </div>

      {/* Receipt Lookup Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          playSound("click");
          void lookupByCode(lookupCode);
        }}
        className="bg-white rounded-3xl border border-[#EAE5DC] p-5 flex flex-col sm:flex-row gap-3 shadow-sm"
      >
        <div className="flex-1 flex items-center bg-[#F8F7F4] border border-[#EAE5DC] rounded-full px-4 py-2.5">
          <Search className="w-4 h-4 text-[#202020]/45 mr-2.5" />
          <input
            type="text"
            value={lookupCode}
            onChange={(e) => setLookupCode(e.target.value)}
            placeholder="Enter Booking ID (e.g. AR-9014C)"
            className="w-full bg-transparent text-sm text-[#202020] focus:outline-none font-mono uppercase"
          />
        </div>
        <button
          type="submit"
          className="rounded-full bg-[#202020] text-[#F8F7F4] px-6 py-2.5 text-sm font-medium hover:bg-[#333] transition"
        >
          Find Receipt
        </button>
      </form>

      {lookupError && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800">
          {lookupError}
        </div>
      )}

      {lookedUpBooking && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-3xl border border-[#C6A875] p-6 shadow-md space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-dashed border-[#EAE5DC]">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#9c7e4c] font-semibold">
                Verified Digital Receipt
              </p>
              <h2 className="font-mono text-2xl font-bold text-[#202020]">
                {lookedUpBooking.booking_code}
              </h2>
            </div>
            <span className="rounded-full bg-[#EAE5DC] px-4 py-1.5 text-xs font-semibold text-[#202020]">
              {lookedUpBooking.booking_status}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-xs text-[#202020]/50">Venue</p>
              <Link
                href={`/shops/${lookedUpBooking.shop_slug}`}
                className="font-semibold text-[#202020] hover:underline"
              >
                {lookedUpBooking.shop_name}
              </Link>
              <p className="text-xs text-[#202020]/60 flex items-center gap-1 mt-0.5">
                <MapPin className="w-3 h-3 text-[#C6A875]" />
                {lookedUpBooking.shop_location}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#202020]/50">Service &amp; Guest</p>
              <p className="font-semibold text-[#202020]">
                {lookedUpBooking.service_name}
              </p>
              <p className="text-xs text-[#202020]/60 mt-0.5">
                Alias: {lookedUpBooking.customer_name}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#202020]/50">Schedule</p>
              <p className="font-semibold text-[#202020] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#C6A875]" />
                {lookedUpBooking.booking_date} at {lookedUpBooking.booking_time}
              </p>
              {lookedUpBooking.promotion_applied && (
                <p className="text-xs text-[#9c7e4c] flex items-center gap-1 mt-1">
                  <Sparkles className="w-3 h-3" />
                  {lookedUpBooking.promotion_applied}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE5DC] px-4 py-2 text-xs font-medium hover:bg-[#F8F7F4]"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Receipt
            </button>
          </div>
        </motion.div>
      )}

      {/* Account-Isolated Bookings */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif-display text-2xl text-[#202020]">
            Account Reservations
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-[#202020]/60">
            <ShieldCheck className="w-3.5 h-3.5 text-[#C6A875]" />
            Isolated per account • 5m idle auto-lock
          </span>
        </div>

        {loading ? (
          <div className="h-32 rounded-3xl bg-[#EAE5DC]/50 animate-pulse" />
        ) : sessionBookings.length === 0 ? (
          <div className="bg-white rounded-3xl border border-[#EAE5DC] p-10 text-center space-y-3">
            <Receipt className="w-8 h-8 text-[#C6A875] mx-auto" />
            <p className="font-serif-display text-xl text-[#202020]">
              No reservations on this account yet
            </p>
            <p className="text-xs text-[#202020]/60 max-w-md mx-auto">
              Book a venue on the marketplace to see your account&apos;s digital
              receipts here.
            </p>
            <Link
              href="/#discover"
              className="inline-block rounded-full bg-[#202020] text-[#F8F7F4] px-5 py-2.5 text-xs font-medium hover:bg-[#333]"
            >
              Discover Venues
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {sessionBookings.map((b) => (
              <div
                key={b.booking_id}
                className="bg-white rounded-3xl border border-[#EAE5DC] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-bold text-[#202020]">
                      {b.booking_code}
                    </span>
                    <span className="rounded-full bg-[#EAE5DC] px-2.5 py-0.5 text-[11px] font-semibold">
                      {b.booking_status}
                    </span>
                  </div>
                  <p className="font-serif-display text-xl text-[#202020]">
                    {b.shop_name}
                  </p>
                  <p className="text-xs text-[#202020]/65">
                    {b.service_name} • {b.booking_date} at {b.booking_time}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLookupCode(b.booking_code);
                      void lookupByCode(b.booking_code);
                    }}
                    className="rounded-full border border-[#EAE5DC] px-4 py-2 text-xs font-medium hover:bg-[#F8F7F4]"
                  >
                    View Receipt
                  </button>
                  {(b.booking_status === "Pending" ||
                    b.booking_status === "Confirmed") && (
                    <button
                      type="button"
                      onClick={() => void handleCancel(b.booking_code)}
                      className="inline-flex items-center gap-1 rounded-full border border-rose-200 text-rose-700 px-3.5 py-2 text-xs font-medium hover:bg-rose-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function BookingsClient() {
  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto px-6 py-16 text-sm text-[#202020]/60">
          Loading booking receipts...
        </div>
      }
    >
      <BookingsContent />
    </Suspense>
  );
}
