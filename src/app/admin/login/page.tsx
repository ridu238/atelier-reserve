"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Lock, Shield, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AppProviders";

export default function AdminLoginPage() {
  const router = useRouter();
  const { refreshSession, playSound, notify } = useApp();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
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
        user?: { role: string };
        error?: string;
      };

      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        return;
      }

      if (data.user?.role !== "admin") {
        setError("This account does not have administrator privileges.");
        return;
      }

      await refreshSession();
      playSound("success");
      notify("Signed in to Admin Console.", "success");
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[82vh] flex items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="w-full max-w-md bg-white rounded-[2rem] border border-[#EAE5DC] shadow-[0_20px_50px_rgba(32,32,32,0.08)] p-8 space-y-6"
      >
        <div className="flex items-center justify-between">
          <div className="w-11 h-11 rounded-2xl bg-[#202020] text-[#C6A875] flex items-center justify-center">
            <Shield className="w-5 h-5" />
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-[#202020]/60 hover:text-[#202020]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Marketplace
          </Link>
        </div>

        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#C6A875] font-semibold">
            Restricted Console
          </p>
          <h1 className="font-serif-display text-3xl text-[#202020] mt-1">
            Administrator Sign In
          </h1>
          <p className="text-xs text-[#202020]/60 mt-1.5 leading-relaxed">
            Role-based access control enforced server-side. Sessions expire
            automatically after 5 minutes of inactivity.
          </p>
        </div>

        {error && (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#202020] mb-1.5">
              Administrator Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@atelierreserve.com"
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
              placeholder="Enter administrator password"
              className="w-full rounded-xl bg-[#F8F7F4] border border-[#EAE5DC] px-4 py-2.5 text-sm text-[#202020] focus:outline-none focus:border-[#C6A875]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-[#202020] text-[#F8F7F4] py-3.5 text-sm font-semibold hover:bg-[#333] active:scale-[0.98] transition flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Lock className="w-4 h-4 text-[#C6A875]" />
            <span>{submitting ? "Verifying..." : "Enter Admin Console"}</span>
          </button>
        </form>

        <div className="pt-4 border-t border-[#EAE5DC] flex items-center gap-2 text-[11px] text-[#202020]/55">
          <ShieldCheck className="w-4 h-4 text-[#C6A875] shrink-0" />
          <span>
            Configure credentials via environment variables (`ADMIN_EMAIL` /
            `ADMIN_PASSWORD`).
          </span>
        </div>
      </motion.div>
    </div>
  );
}
