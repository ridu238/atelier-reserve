"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Clock,
  LogOut,
  Search,
  Shield,
  ShieldCheck,
  User,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useApp } from "./AppProviders";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    soundEnabled,
    toggleSound,
    playSound,
    user,
    refreshSession,
    logout,
    notify,
    secondsRemaining,
  } = useApp();

  const [searchValue, setSearchValue] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [guestAlias, setGuestAlias] = useState("");
  const [savingAlias, setSavingAlias] = useState(false);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    playSound("click");
    const q = searchValue.trim();
    router.push(q ? `/?q=${encodeURIComponent(q)}#discover` : "/#discover");
  };

  const handleStartGuestSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAlias(true);
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "guest",
          displayName: guestAlias.trim() || "Private Guest",
        }),
      });
      if (res.ok) {
        await refreshSession();
        setGuestAlias("");
        notify("Privacy-first guest session activated.", "success");
      }
    } finally {
      setSavingAlias(false);
    }
  };

  const isAuthOrAdminRoute =
    pathname.startsWith("/admin") || pathname.startsWith("/login");

  return (
    <header className="sticky top-0 z-40 glass-panel border-b border-[#EAE5DC]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between gap-4">
        {/* Modern Application Logo */}
        <Link
          href="/"
          onClick={() => playSound("click")}
          className="flex items-center gap-3 shrink-0 group"
        >
          <div className="w-9 h-9 rounded-full bg-[#202020] text-[#C6A875] flex items-center justify-center font-serif-display text-lg tracking-tight group-hover:scale-105 transition-transform duration-300">
            A
          </div>
          <div className="flex flex-col">
            <span className="font-serif-display text-lg leading-none tracking-tight text-[#202020]">
              Atelier Reserve
            </span>
            <span className="text-[10px] uppercase tracking-[0.22em] text-[#202020]/55 mt-0.5">
              Curated Marketplace
            </span>
          </div>
        </Link>

        {/* Search Bar */}
        {!isAuthOrAdminRoute && (
          <form
            onSubmit={handleSearchSubmit}
            className="hidden md:flex items-center flex-1 max-w-md bg-white/85 border border-[#EAE5DC] rounded-full px-4 py-2 focus-within:border-[#C6A875] focus-within:bg-white transition-all shadow-[0_2px_10px_rgba(32,32,32,0.03)]"
          >
            <Search className="w-4 h-4 text-[#202020]/45 mr-2.5 shrink-0" />
            <input
              type="search"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Search restaurants, barbers, salons, studios..."
              aria-label="Search businesses"
              className="w-full bg-transparent text-sm text-[#202020] placeholder:text-[#202020]/40 focus:outline-none"
            />
          </form>
        )}

        {/* Navigation Menu + Controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          <nav className="hidden lg:flex items-center gap-1 text-sm font-medium">
            <Link
              href="/#discover"
              onClick={() => playSound("click")}
              className={`px-3.5 py-2 rounded-full transition ${
                pathname === "/"
                  ? "text-[#202020] bg-[#EAE5DC]/70"
                  : "text-[#202020]/70 hover:text-[#202020] hover:bg-[#EAE5DC]/40"
              }`}
            >
              Discover
            </Link>
            <Link
              href="/#promotions"
              onClick={() => playSound("click")}
              className="px-3.5 py-2 rounded-full text-[#202020]/70 hover:text-[#202020] hover:bg-[#EAE5DC]/40 transition"
            >
              Promotions
            </Link>
            <Link
              href="/bookings"
              onClick={() => playSound("click")}
              className={`px-3.5 py-2 rounded-full transition ${
                pathname === "/bookings"
                  ? "text-[#202020] bg-[#EAE5DC]/70"
                  : "text-[#202020]/70 hover:text-[#202020] hover:bg-[#EAE5DC]/40"
              }`}
            >
              My Bookings
            </Link>
            <Link
              href="/admin"
              onClick={() => playSound("click")}
              className={`px-3.5 py-2 rounded-full transition ${
                pathname.startsWith("/admin")
                  ? "text-[#202020] bg-[#EAE5DC]/70"
                  : "text-[#202020]/70 hover:text-[#202020] hover:bg-[#EAE5DC]/40"
              }`}
            >
              Admin
            </Link>
          </nav>

          {/* Sound ON/OFF Toggle */}
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundEnabled ? "Turn UI sound off" : "Turn UI sound on"}
            title={soundEnabled ? "Sound Effects: ON" : "Sound Effects: OFF"}
            className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium border transition active:scale-95 ${
              soundEnabled
                ? "bg-[#202020] text-[#F8F7F4] border-[#202020]"
                : "bg-white/80 text-[#202020]/75 border-[#EAE5DC] hover:border-[#C6A875]"
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-[#C6A875]" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {soundEnabled ? "Sound On" : "Sound Off"}
            </span>
          </button>

          {/* User Profile / Privacy Settings */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                playSound("click");
                setProfileOpen((o) => !o);
              }}
              aria-label="Profile and privacy settings"
              className="flex items-center gap-2 rounded-full bg-white border border-[#EAE5DC] pl-2.5 pr-3 py-1.5 text-xs font-medium text-[#202020] hover:border-[#C6A875] transition active:scale-95"
            >
              <span className="w-6 h-6 rounded-full bg-[#EAE5DC] flex items-center justify-center">
                {user?.role === "admin" ? (
                  <Shield className="w-3.5 h-3.5 text-[#202020]" />
                ) : (
                  <User className="w-3.5 h-3.5 text-[#202020]" />
                )}
              </span>
              <span className="hidden sm:inline max-w-[140px] truncate">
                {user
                  ? `${
                      user.role === "admin"
                        ? "Admin"
                        : user.role === "customer"
                        ? "Customer"
                        : "Guest"
                    } · ${user.displayName}`
                  : "Sign In"}
              </span>
            </button>

            <AnimatePresence>
              {profileOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.97 }}
                  transition={{ duration: 0.2 }}
                  className="absolute right-0 mt-2 w-80 bg-white rounded-3xl shadow-2xl border border-[#EAE5DC] p-5 z-50"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.18em] text-[#C6A875] font-semibold">
                        {user?.role === "admin"
                          ? "Verified Administrator"
                          : user?.role === "customer"
                          ? "Verified Customer Account"
                          : user
                          ? "Guest Privacy Session"
                          : "Sign In Required"}
                      </p>
                      <h4 className="font-serif-display text-lg text-[#202020] mt-0.5">
                        {user ? user.displayName : "Anonymous Guest"}
                      </h4>
                    </div>
                    <button
                      onClick={() => setProfileOpen(false)}
                      className="text-[#202020]/50 hover:text-[#202020]"
                      aria-label="Close profile menu"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {user && secondsRemaining !== null && (
                    <div className="mb-3 rounded-2xl bg-[#F8F7F4] px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-[#202020]/70">
                        <Clock className="w-3.5 h-3.5 text-[#C6A875]" />
                        Inactivity auto-lock
                      </span>
                      <span className="font-mono font-semibold text-[#202020]">
                        {Math.floor(secondsRemaining / 60)}:
                        {String(secondsRemaining % 60).padStart(2, "0")}
                      </span>
                    </div>
                  )}

                  {!user && (
                    <form onSubmit={handleStartGuestSession} className="mb-3 space-y-2">
                      <label className="block text-xs text-[#202020]/65">
                        Set an optional booking alias (no personal ID required):
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={guestAlias}
                          onChange={(e) => setGuestAlias(e.target.value)}
                          placeholder="e.g. Alex M."
                          maxLength={40}
                          className="flex-1 rounded-xl border border-[#EAE5DC] bg-[#F8F7F4] px-3 py-1.5 text-xs focus:outline-none focus:border-[#C6A875]"
                        />
                        <button
                          type="submit"
                          disabled={savingAlias}
                          className="rounded-xl bg-[#202020] text-[#F8F7F4] px-3 py-1.5 text-xs font-medium hover:bg-[#333]"
                        >
                          Save
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="rounded-2xl bg-[#F8F7F4] p-3 mb-3 text-[11px] text-[#202020]/70 space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-[#202020]">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#C6A875]" />
                      <span>Zero Unnecessary Data</span>
                    </div>
                    <p>
                      We never collect IC numbers, home addresses, birthdates, or
                      payment card numbers.
                    </p>
                  </div>

                  <div className="flex flex-col gap-1.5 text-xs font-medium">
                    <Link
                      href="/bookings"
                      onClick={() => setProfileOpen(false)}
                      className="px-3 py-2 rounded-xl hover:bg-[#EAE5DC]/50 transition text-[#202020]"
                    >
                      View Booking Receipts
                    </Link>
                    <Link
                      href="/login"
                      onClick={() => setProfileOpen(false)}
                      className="px-3 py-2 rounded-xl hover:bg-[#EAE5DC]/50 transition text-[#202020]"
                    >
                      Switch Account / Sign In
                    </Link>
                    {user && (
                      <button
                        onClick={async () => {
                          setProfileOpen(false);
                          await logout();
                          router.push("/login");
                          router.refresh();
                        }}
                        className="flex items-center gap-2 px-3 py-2 rounded-xl text-rose-700 hover:bg-rose-50 transition text-left"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Sign Out
                      </button>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
}
