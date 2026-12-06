"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { useApp } from "@/components/AppProviders";

type AuthMode = "signin" | "register";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "";
  const { refreshSession, playSound, notify } = useApp();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [guestAlias, setGuestAlias] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    playSound("click");

    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "login",
          email: email.trim(),
          password,
        }),
      });

      const data = (await res.json()) as {
        user?: { role: "customer" | "admin"; displayName: string };
        error?: string;
      };

      if (!res.ok || !data.user) {
        setError(data.error || "Invalid email or password.");
        return;
      }

      await refreshSession();
      playSound("success");
      const roleLabel =
        data.user.role === "admin" ? "Administrator" : "Customer";
      notify(`Verified ${roleLabel}: ${data.user.displayName}`, "success");

      if (data.user.role === "admin") {
        router.push(nextPath.startsWith("/admin") ? nextPath : "/admin");
      } else {
        router.push(nextPath && !nextPath.startsWith("/admin") ? nextPath : "/");
      }
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    playSound("click");

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          email: email.trim(),
          password,
        }),
      });

      const data = (await res.json()) as {
        user?: { displayName: string };
        error?: string;
      };

      if (!res.ok || !data.user) {
        setError(data.error || "Could not create account.");
        return;
      }

      await refreshSession();
      playSound("success");
      notify(
        `Welcome, ${data.user.displayName}! Customer account verified.`,
        "success"
      );
      router.push(nextPath && !nextPath.startsWith("/admin") ? nextPath : "/");
      router.refresh();
    } catch {
      setError("Network error while creating account.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestContinue = async () => {
    setError("");
    setSubmitting(true);
    playSound("click");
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
        notify("Entered in Guest Mode.", "info");
        router.push(nextPath && !nextPath.startsWith("/admin") ? nextPath : "/");
        router.refresh();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-12 bg-[radial-gradient(circle_at_top,_rgba(198,168,117,0.16),_transparent_55%)]">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white rounded-[2rem] border border-[#EAE5DC] shadow-[0_24px_60px_rgba(32,32,32,0.09)] overflow-hidden"
      >
        {/* Editorial Left Panel */}
        <div className="lg:col-span-5 bg-[#202020] text-[#F8F7F4] p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden">
          <img
            src="/images/shops/hero-atelier.jpg"
            alt="Atelier Reserve"
            className="absolute inset-0 w-full h-full object-cover opacity-25"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#202020]/75 via-[#202020]/80 to-[#202020]" />

          <div className="relative z-10 space-y-5">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-full bg-[#C6A875] text-[#202020] flex items-center justify-center font-serif-display text-lg font-semibold">
                A
              </span>
              <span className="font-serif-display text-xl tracking-tight">
                Atelier Reserve
              </span>
            </div>

            <div className="space-y-2 pt-4">
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#C6A875] font-semibold">
                Account Verification
              </p>
              <h1 className="font-serif-display text-3xl sm:text-4xl leading-tight text-white">
                One entrance for customers &amp; administrators.
              </h1>
              <p className="text-xs text-white/75 leading-relaxed pt-1">
                Sign in with your personal customer account to keep your own
                private booking history and digital receipts, create a new
                customer profile, or sign in as an administrator.
              </p>
            </div>
          </div>

          <div className="relative z-10 pt-8 space-y-3 text-xs text-white/80">
            <div className="flex items-start gap-2.5">
              <UserCheck className="w-4 h-4 text-[#C6A875] shrink-0 mt-0.5" />
              <span>
                Automatic role verification routes Customers to discovery and
                Admins to the management console.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#C6A875] shrink-0 mt-0.5" />
              <span>
                Privacy-first: zero IC number, home address, birth date, or
                card storage. Auto-locks after 5 minutes idle.
              </span>
            </div>
          </div>
        </div>

        {/* Interactive Right Auth Panel */}
        <div className="lg:col-span-7 p-7 sm:p-10 space-y-6">
          {/* Mode Switcher */}
          <div className="flex bg-[#F8F7F4] border border-[#EAE5DC] rounded-full p-1">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError("");
                playSound("pop");
              }}
              className={`flex-1 py-2.5 px-4 rounded-full text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                mode === "signin"
                  ? "bg-[#202020] text-[#F8F7F4] shadow-sm"
                  : "text-[#202020]/65 hover:text-[#202020]"
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Sign In (Customer / Admin)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
                playSound("pop");
              }}
              className={`flex-1 py-2.5 px-4 rounded-full text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                mode === "register"
                  ? "bg-[#202020] text-[#F8F7F4] shadow-sm"
                  : "text-[#202020]/65 hover:text-[#202020]"
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>New Customer Account</span>
            </button>
          </div>

          {error && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800 font-medium">
              {error}
            </div>
          )}

          {mode === "signin" ? (
            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1.5">
                  Account Email
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="elena@example.com or admin@atelierreserve.com"
                  className="w-full rounded-xl bg-[#F8F7F4] border border-[#EAE5DC] px-4 py-2.5 text-sm text-[#202020] focus:outline-none focus:border-[#C6A875]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl bg-[#F8F7F4] border border-[#EAE5DC] px-4 py-2.5 text-sm text-[#202020] focus:outline-none focus:border-[#C6A875]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-[#202020] text-[#F8F7F4] py-3.5 text-sm font-semibold hover:bg-[#333] active:scale-[0.98] transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <span>
                  {submitting ? "Verifying Account..." : "Verify & Enter"}
                </span>
                <ArrowRight className="w-4 h-4 text-[#C6A875]" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1.5">
                  Display Name / Booking Alias *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Aisyah Rahman"
                  className="w-full rounded-xl bg-[#F8F7F4] border border-[#EAE5DC] px-4 py-2.5 text-sm text-[#202020] focus:outline-none focus:border-[#C6A875]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1.5">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl bg-[#F8F7F4] border border-[#EAE5DC] px-4 py-2.5 text-sm text-[#202020] focus:outline-none focus:border-[#C6A875]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1.5">
                  Password (minimum 8 characters) *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a secure password"
                  className="w-full rounded-xl bg-[#F8F7F4] border border-[#EAE5DC] px-4 py-2.5 text-sm text-[#202020] focus:outline-none focus:border-[#C6A875]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-[#202020] text-[#F8F7F4] py-3.5 text-sm font-semibold hover:bg-[#333] active:scale-[0.98] transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4 text-[#C6A875]" />
                <span>
                  {submitting
                    ? "Creating Customer Account..."
                    : "Create Customer Account & Enter"}
                </span>
              </button>
            </form>
          )}

          {/* Optional Guest Access */}
          <div className="pt-5 border-t border-[#EAE5DC] space-y-3">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#202020]/50 font-semibold">
              Or continue without saving an account
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={guestAlias}
                onChange={(e) => setGuestAlias(e.target.value)}
                placeholder="Optional guest alias (e.g. Guest #12)"
                maxLength={40}
                className="flex-1 rounded-full bg-[#F8F7F4] border border-[#EAE5DC] px-4 py-2 text-xs text-[#202020] focus:outline-none focus:border-[#C6A875]"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={handleGuestContinue}
                className="rounded-full border border-[#EAE5DC] bg-white px-5 py-2 text-xs font-medium text-[#202020] hover:bg-[#EAE5DC]/50 transition shrink-0"
              >
                Continue as Guest
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[80vh] flex items-center justify-center text-sm text-[#202020]/60">
          Loading verification portal...
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
