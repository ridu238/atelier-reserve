"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Printer,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type { ShopDetails, SlotAvailability } from "@/lib/queries";
import { useApp } from "./AppProviders";

interface BookingReceipt {
  booking_id: string;
  booking_code: string;
  shop_name: string;
  shop_location: string;
  service_name: string;
  service_duration: number;
  service_price: number;
  customer_name: string;
  customer_contact: string;
  booking_date: string;
  booking_time: string;
  booking_status: string;
  promotion_applied: string;
  created_at: string;
}

export function BookingModal({
  shop,
  open,
  onClose,
}: {
  shop: ShopDetails;
  open: boolean;
  onClose: () => void;
}) {
  const { user, refreshSession, playSound, notify } = useApp();

  const hasServices = shop.services.length > 0;
  const [step, setStep] = useState<number>(hasServices ? 1 : 2);
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    shop.services[0]?.service_id || ""
  );
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [slots, setSlots] = useState<SlotAvailability[]>([]);
  const [dayClosed, setDayClosed] = useState(false);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedTime, setSelectedTime] = useState<string>("");

  const [customerName, setCustomerName] = useState<string>(
    user?.displayName && user.role !== "admin" ? user.displayName : ""
  );
  const [customerContact, setCustomerContact] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [receipt, setReceipt] = useState<BookingReceipt | null>(null);

  // Build upcoming 14 days strip
  const upcomingDates = Array.from({ length: 14 }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() + idx);
    return {
      ymd: d.toISOString().slice(0, 10),
      weekday: d.toLocaleDateString("en-US", { weekday: "short" }),
      dayNum: d.getDate(),
      month: d.toLocaleDateString("en-US", { month: "short" }),
    };
  });

  useEffect(() => {
    if (!open) return;
    setErrorMsg("");
  }, [open]);

  // Fetch live slot availability when date changes
  useEffect(() => {
    if (!open || !selectedDate) return;
    let active = true;
    async function loadSlots() {
      setLoadingSlots(true);
      setSelectedTime("");
      try {
        const res = await fetch(
          `/api/shops/${shop.shop_id}/availability?date=${encodeURIComponent(
            selectedDate
          )}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          closed: boolean;
          slots: SlotAvailability[];
        };
        if (active) {
          setDayClosed(data.closed);
          setSlots(data.slots);
        }
      } finally {
        if (active) setLoadingSlots(false);
      }
    }
    void loadSlots();
    return () => {
      active = false;
    };
  }, [open, selectedDate, shop.shop_id]);

  if (!open) return null;

  const selectedService = shop.services.find(
    (s) => s.service_id === selectedServiceId
  );

  const handleConfirmBooking = async () => {
    setErrorMsg("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: shop.shop_id,
          serviceId: selectedServiceId || null,
          bookingDate: selectedDate,
          bookingTime: selectedTime,
          customerName,
          customerContact,
          notes,
        }),
      });

      const data = (await res.json()) as {
        booking?: BookingReceipt;
        error?: string;
      };

      if (!res.ok || !data.booking) {
        setErrorMsg(data.error || "Unable to confirm booking.");
        // If conflict, refresh slots so user sees updated availability
        if (res.status === 409) {
          const slotRes = await fetch(
            `/api/shops/${shop.shop_id}/availability?date=${encodeURIComponent(
              selectedDate
            )}`
          );
          if (slotRes.ok) {
            const slotData = (await slotRes.json()) as {
              closed: boolean;
              slots: SlotAvailability[];
            };
            setSlots(slotData.slots);
            setSelectedTime("");
            setStep(3);
          }
        }
        return;
      }

      setReceipt(data.booking);
      setStep(6);
      playSound("success");
      notify(`Booking ${data.booking.booking_code} confirmed!`, "success");
      await refreshSession();
    } catch {
      setErrorMsg("Network error while confirming reservation.");
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setReceipt(null);
    setStep(hasServices ? 1 : 2);
    setSelectedTime("");
    setErrorMsg("");
    onClose();
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-[#202020]/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`Book reservation at ${shop.shop_name}`}
          initial={{ opacity: 0, y: 28, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.98 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="bg-[#F8F7F4] w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#EAE5DC] max-h-[92vh] flex flex-col overflow-hidden"
        >
          {/* Modal Header */}
          <div className="px-6 py-4 bg-white border-b border-[#EAE5DC] flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#C6A875] font-semibold">
                {receipt ? "Digital Receipt" : "Private Reservation"}
              </p>
              <h3 className="font-serif-display text-xl text-[#202020]">
                {shop.shop_name}
              </h3>
            </div>
            <button
              type="button"
              onClick={resetAndClose}
              aria-label="Close booking dialog"
              className="w-9 h-9 rounded-full bg-[#F8F7F4] flex items-center justify-center text-[#202020]/70 hover:text-[#202020] transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Progress Stepper (when not on final receipt) */}
          {!receipt && (
            <div className="px-6 py-3 bg-white/70 border-b border-[#EAE5DC] flex items-center gap-2 text-xs">
              {[
                ...(hasServices ? [{ num: 1, label: "Service" }] : []),
                { num: 2, label: "Date" },
                { num: 3, label: "Time" },
                { num: 4, label: "Details" },
                { num: 5, label: "Review" },
              ].map((s, idx, arr) => (
                <React.Fragment key={s.num}>
                  <span
                    className={`inline-flex items-center gap-1.5 font-medium ${
                      step === s.num
                        ? "text-[#202020]"
                        : step > s.num
                        ? "text-[#9c7e4c]"
                        : "text-[#202020]/40"
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
                        step === s.num
                          ? "bg-[#202020] text-[#F8F7F4]"
                          : step > s.num
                          ? "bg-[#C6A875]/30 text-[#202020]"
                          : "bg-[#EAE5DC] text-[#202020]/50"
                      }`}
                    >
                      {step > s.num ? <Check className="w-3 h-3" /> : idx + 1}
                    </span>
                    <span className="hidden sm:inline">{s.label}</span>
                  </span>
                  {idx < arr.length - 1 && (
                    <span className="flex-1 h-px bg-[#EAE5DC]" />
                  )}
                </React.Fragment>
              ))}
            </div>
          )}

          {/* Body Content */}
          <div className="p-6 overflow-y-auto space-y-5 flex-1">
            {errorMsg && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800 font-medium">
                {errorMsg}
              </div>
            )}

            {/* Step 1: Select Service */}
            {step === 1 && hasServices && (
              <div className="space-y-3">
                <h4 className="font-serif-display text-xl text-[#202020]">
                  Select your experience
                </h4>
                <div className="space-y-2.5">
                  {shop.services.map((srv) => {
                    const active = selectedServiceId === srv.service_id;
                    return (
                      <button
                        key={srv.service_id}
                        type="button"
                        onClick={() => {
                          setSelectedServiceId(srv.service_id);
                          playSound("pop");
                        }}
                        className={`w-full text-left rounded-2xl p-4 border transition flex items-start justify-between gap-4 ${
                          active
                            ? "bg-white border-[#202020] shadow-sm"
                            : "bg-white/70 border-[#EAE5DC] hover:border-[#C6A875]"
                        }`}
                      >
                        <div>
                          <p className="font-medium text-sm text-[#202020]">
                            {srv.service_name}
                          </p>
                          <p className="text-xs text-[#202020]/60 mt-1">
                            {srv.description}
                          </p>
                          <p className="text-[11px] text-[#9c7e4c] mt-2 font-medium flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {srv.duration} mins
                          </p>
                        </div>
                        <span className="font-serif-display text-lg text-[#202020] shrink-0">
                          ${srv.price}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 2: Select Date */}
            {step === 2 && (
              <div className="space-y-4">
                <h4 className="font-serif-display text-xl text-[#202020]">
                  Choose a preferred date
                </h4>
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                  {upcomingDates.map((d) => {
                    const active = selectedDate === d.ymd;
                    return (
                      <button
                        key={d.ymd}
                        type="button"
                        onClick={() => {
                          setSelectedDate(d.ymd);
                          playSound("pop");
                        }}
                        className={`min-w-[74px] rounded-2xl py-3 px-2 border text-center transition shrink-0 ${
                          active
                            ? "bg-[#202020] text-[#F8F7F4] border-[#202020]"
                            : "bg-white border-[#EAE5DC] text-[#202020] hover:border-[#C6A875]"
                        }`}
                      >
                        <p className="text-[10px] uppercase tracking-wider opacity-70">
                          {d.weekday}
                        </p>
                        <p className="font-serif-display text-xl my-0.5">
                          {d.dayNum}
                        </p>
                        <p className="text-[10px] opacity-70">{d.month}</p>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-xs text-[#202020]/65 mb-1.5">
                    Or pick an exact calendar date:
                  </label>
                  <input
                    type="date"
                    value={selectedDate}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="rounded-xl bg-white border border-[#EAE5DC] px-3.5 py-2 text-sm text-[#202020] focus:outline-none focus:border-[#C6A875]"
                  />
                </div>
              </div>
            )}

            {/* Step 3: Select Available Time Slot */}
            {step === 3 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-serif-display text-xl text-[#202020]">
                    Available times on {selectedDate}
                  </h4>
                </div>

                {loadingSlots ? (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <div
                        key={i}
                        className="h-11 rounded-xl bg-[#EAE5DC]/60 animate-pulse"
                      />
                    ))}
                  </div>
                ) : dayClosed ? (
                  <div className="bg-white rounded-2xl border border-[#EAE5DC] p-6 text-center text-sm text-[#202020]/65">
                    This venue is closed on {selectedDate}. Please select another
                    date.
                  </div>
                ) : slots.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#EAE5DC] p-6 text-center text-sm text-[#202020]/65">
                    No time slots are open for this date.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {slots.map((slot) => {
                      const active = selectedTime === slot.time;
                      return (
                        <button
                          key={slot.time}
                          type="button"
                          disabled={!slot.available}
                          onClick={() => {
                            setSelectedTime(slot.time);
                            playSound("pop");
                          }}
                          className={`rounded-xl py-2.5 px-3 text-sm font-medium border transition ${
                            !slot.available
                              ? "bg-[#EAE5DC]/40 border-[#EAE5DC] text-[#202020]/30 line-through cursor-not-allowed"
                              : active
                              ? "bg-[#202020] text-[#F8F7F4] border-[#202020]"
                              : "bg-white border-[#EAE5DC] text-[#202020] hover:border-[#C6A875]"
                          }`}
                        >
                          {slot.time}
                        </button>
                      );
                    })}
                  </div>
                )}
                <p className="text-[11px] text-[#202020]/55">
                  Unavailable or already-booked slots are automatically disabled and
                  verified server-side.
                </p>
              </div>
            )}

            {/* Step 4: Privacy-First Minimum Information */}
            {step === 4 && (
              <div className="space-y-4">
                <h4 className="font-serif-display text-xl text-[#202020]">
                  Guest Details
                </h4>

                <div className="rounded-2xl bg-[#EAE5DC]/55 border border-[#EAE5DC] p-4 flex items-start gap-3 text-xs text-[#202020]/80">
                  <ShieldCheck className="w-4 h-4 text-[#9c7e4c] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#202020]">
                      Privacy-First Booking Guarantee
                    </p>
                    <p className="mt-0.5 leading-relaxed">
                      We collect only the minimum details needed to hold your slot.
                      No IC number, home address, birth date, or payment card
                      information is ever requested or stored.
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#202020] mb-1.5">
                      Name or Booking Alias *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Elena V. or Guest #42"
                      maxLength={80}
                      className="w-full rounded-xl bg-white border border-[#EAE5DC] px-4 py-2.5 text-sm text-[#202020] focus:outline-none focus:border-[#C6A875]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#202020] mb-1.5">
                      Contact Method (Email or Phone — optional for guest privacy)
                    </label>
                    <input
                      type="text"
                      value={customerContact}
                      onChange={(e) => setCustomerContact(e.target.value)}
                      placeholder="email@example.com or +1 555-0100"
                      maxLength={120}
                      className="w-full rounded-xl bg-white border border-[#EAE5DC] px-4 py-2.5 text-sm text-[#202020] focus:outline-none focus:border-[#C6A875]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#202020] mb-1.5">
                      Special Preference (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Quiet corner table, fragrance-free preference, etc."
                      maxLength={240}
                      className="w-full rounded-xl bg-white border border-[#EAE5DC] px-4 py-2.5 text-sm text-[#202020] focus:outline-none focus:border-[#C6A875]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Step 5: Review Summary */}
            {step === 5 && (
              <div className="space-y-4">
                <h4 className="font-serif-display text-xl text-[#202020]">
                  Review Reservation Summary
                </h4>
                <div className="bg-white rounded-2xl border border-[#EAE5DC] p-5 space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[#202020]/60">Venue</span>
                    <span className="font-medium text-[#202020]">
                      {shop.shop_name}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#202020]/60">Service</span>
                    <span className="font-medium text-[#202020]">
                      {selectedService
                        ? `${selectedService.service_name} ($${selectedService.price})`
                        : "General Reservation"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#202020]/60">Date & Time</span>
                    <span className="font-medium text-[#202020]">
                      {selectedDate} at {selectedTime}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#202020]/60">Guest Alias</span>
                    <span className="font-medium text-[#202020]">
                      {customerName}
                    </span>
                  </div>
                  {customerContact && (
                    <div className="flex justify-between">
                      <span className="text-[#202020]/60">Contact</span>
                      <span className="font-medium text-[#202020]">
                        {customerContact}
                      </span>
                    </div>
                  )}
                  {shop.active_promotion && (
                    <div className="pt-2 border-t border-[#EAE5DC] flex items-center justify-between text-xs text-[#9c7e4c] font-semibold">
                      <span className="flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        Active Promotion
                      </span>
                      <span>
                        {shop.active_promotion.title} (
                        {shop.active_promotion.discount})
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Step 6: Animated Digital Booking Receipt */}
            {step === 6 && receipt && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-5"
              >
                <div className="text-center space-y-2">
                  <motion.div
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.4, delay: 0.08 }}
                    className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto"
                  >
                    <CheckCircle2 className="w-8 h-8" />
                  </motion.div>
                  <h4 className="font-serif-display text-2xl text-[#202020]">
                    Reservation Received
                  </h4>
                  <p className="text-xs text-[#202020]/65">
                    Save your booking reference code to inspect or manage your
                    visit.
                  </p>
                </div>

                {/* Digital Receipt Card */}
                <div className="bg-white rounded-3xl border border-[#EAE5DC] p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-4 border-b border-dashed border-[#EAE5DC]">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.2em] text-[#202020]/50">
                        Booking ID
                      </p>
                      <p className="font-mono text-xl font-bold text-[#202020]">
                        {receipt.booking_code}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#EAE5DC] px-3 py-1 text-xs font-semibold text-[#202020]">
                      {receipt.booking_status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-[#202020]/50">Venue</p>
                      <p className="font-semibold text-[#202020] mt-0.5">
                        {receipt.shop_name}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#202020]/50">Service</p>
                      <p className="font-semibold text-[#202020] mt-0.5">
                        {receipt.service_name}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#202020]/50">Date & Time</p>
                      <p className="font-semibold text-[#202020] mt-0.5 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#C6A875]" />
                        {receipt.booking_date} • {receipt.booking_time}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#202020]/50">Guest Alias</p>
                      <p className="font-semibold text-[#202020] mt-0.5">
                        {receipt.customer_name}
                      </p>
                    </div>
                  </div>

                  {receipt.promotion_applied && (
                    <div className="rounded-xl bg-[#F8F7F4] px-3 py-2 text-xs text-[#9c7e4c] font-medium flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Privilege applied: {receipt.promotion_applied}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-full border border-[#EAE5DC] bg-white px-4 py-2.5 text-xs font-medium text-[#202020] hover:bg-[#EAE5DC]/40 transition"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print Receipt
                  </button>
                  <Link
                    href={`/bookings?code=${encodeURIComponent(
                      receipt.booking_code
                    )}`}
                    onClick={resetAndClose}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#202020] text-[#F8F7F4] px-4 py-2.5 text-xs font-medium hover:bg-[#333] transition"
                  >
                    View in My Bookings
                  </Link>
                </div>
              </motion.div>
            )}
          </div>

          {/* Modal Footer Actions */}
          {!receipt && (
            <div className="px-6 py-4 bg-white border-t border-[#EAE5DC] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  playSound("click");
                  const minStep = hasServices ? 1 : 2;
                  if (step > minStep) setStep(step - 1);
                  else resetAndClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-medium text-[#202020]/75 hover:bg-[#EAE5DC]/50 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{step === (hasServices ? 1 : 2) ? "Cancel" : "Back"}</span>
              </button>

              {step < 5 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (step === 3 && !selectedTime) {
                      setErrorMsg("Please select an available time slot.");
                      return;
                    }
                    if (step === 4 && customerName.trim().length < 2) {
                      setErrorMsg(
                        "Please enter a name or booking alias (at least 2 characters)."
                      );
                      return;
                    }
                    setErrorMsg("");
                    playSound("transition");
                    setStep(step + 1);
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-[#202020] text-[#F8F7F4] px-6 py-2.5 text-xs font-medium hover:bg-[#333] active:scale-[0.98] transition"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#C6A875]" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmBooking}
                  className="inline-flex items-center gap-2 rounded-full bg-[#202020] text-[#F8F7F4] px-6 py-2.5 text-xs font-semibold hover:bg-[#333] active:scale-[0.98] transition disabled:opacity-50"
                >
                  <span>
                    {submitting ? "Confirming..." : "Confirm Reservation"}
                  </span>
                  <Check className="w-3.5 h-3.5 text-[#C6A875]" />
                </button>
              )}
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
