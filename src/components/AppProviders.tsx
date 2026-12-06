"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { AlertTriangle, Bell, CheckCircle2, Clock, ShieldCheck, X } from "lucide-react";
import {
  INACTIVITY_TIMEOUT_MS,
  INACTIVITY_WARNING_MS,
} from "@/lib/constants";
import { soundEngine } from "@/lib/sound";

export interface SessionUser {
  userId?: string | null;
  role: "guest" | "customer" | "admin";
  displayName: string;
  email?: string;
  lastActivityAt: number;
  remainingMs: number;
}

interface ToastItem {
  id: string;
  title: string;
  tone: "info" | "success" | "warning";
}

interface AppContextValue {
  soundEnabled: boolean;
  toggleSound: () => void;
  playSound: (type: "click" | "pop" | "transition" | "success" | "notify") => void;
  user: SessionUser | null;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  notify: (title: string, tone?: "info" | "success" | "warning") => void;
  secondsRemaining: number | null;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProviders");
  return ctx;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [showExpiryWarning, setShowExpiryWarning] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);

  const lastClientActivityRef = useRef<number>(Date.now());
  const lastPingSentRef = useRef<number>(0);

  const notify = useCallback(
    (title: string, tone: "info" | "success" | "warning" = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, tone }]);
      soundEngine.play(tone === "success" ? "success" : "notify");
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const playSound = useCallback(
    (type: "click" | "pop" | "transition" | "success" | "notify") => {
      soundEngine.play(type);
    },
    []
  );

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      soundEngine.setEnabled(next);
      if (next) {
        soundEngine.play("pop");
      }
      return next;
    });
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        authenticated: boolean;
        user: SessionUser | null;
        expiredReason?: string | null;
      };
      if (data.authenticated && data.user) {
        setUser(data.user);
        lastClientActivityRef.current = Date.now();
        setShowExpiryWarning(false);
      } else {
        setUser(null);
        setShowExpiryWarning(false);
        setSecondsRemaining(null);
        if (data.expiredReason === "inactivity") {
          notify("Session expired after 5 minutes of inactivity.", "warning");
        }
      }
    } catch {
      // silent
    }
  }, [notify]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
    } catch {
      // silent
    }
    setUser(null);
    setShowExpiryWarning(false);
    setSecondsRemaining(null);
    notify("Session ended cleanly.", "info");
  }, [notify]);

  const extendSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/ping", { method: "POST" });
      if (res.ok) {
        lastClientActivityRef.current = Date.now();
        setShowExpiryWarning(false);
        setSecondsRemaining(Math.floor(INACTIVITY_TIMEOUT_MS / 1000));
        soundEngine.play("pop");
        notify("Session extended for 5 minutes.", "success");
      } else {
        setUser(null);
        setShowExpiryWarning(false);
        notify("Session has expired. Please sign in again.", "warning");
      }
    } catch {
      // silent
    }
  }, [notify]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  // Activity listener & 5-minute inactivity auto-expiration + 60s warning
  useEffect(() => {
    if (!user) {
      setSecondsRemaining(null);
      setShowExpiryWarning(false);
      return;
    }

    const handleActivity = () => {
      const now = Date.now();
      const elapsed = now - lastClientActivityRef.current;
      // Only auto-refresh if warning modal isn't open (when warning is open, require explicit user click)
      if (elapsed < INACTIVITY_WARNING_MS) {
        lastClientActivityRef.current = now;
        // Throttle server pings to once every 45s
        if (now - lastPingSentRef.current > 45_000) {
          lastPingSentRef.current = now;
          void fetch("/api/auth/ping", { method: "POST" }).catch(() => {});
        }
      }
    };

    const events: Array<keyof WindowEventMap> = [
      "mousedown",
      "keydown",
      "touchstart",
      "scroll",
    ];
    events.forEach((ev) =>
      window.addEventListener(ev, handleActivity, { passive: true })
    );

    const interval = window.setInterval(() => {
      const elapsed = Date.now() - lastClientActivityRef.current;
      const remMs = Math.max(0, INACTIVITY_TIMEOUT_MS - elapsed);
      const remSec = Math.ceil(remMs / 1000);
      setSecondsRemaining(remSec);

      if (elapsed >= INACTIVITY_WARNING_MS && remMs > 0) {
        setShowExpiryWarning((wasOpen) => {
          if (!wasOpen) soundEngine.play("notify");
          return true;
        });
      }

      if (remMs <= 0) {
        window.clearInterval(interval);
        void fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
        setUser(null);
        setShowExpiryWarning(false);
        setSecondsRemaining(null);
        notify(
          "Your session automatically expired after 5 minutes of inactivity.",
          "warning"
        );
        if (
          typeof window !== "undefined" &&
          !window.location.pathname.startsWith("/login")
        ) {
          window.location.href = "/login";
        }
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, handleActivity));
      window.clearInterval(interval);
    };
  }, [user, notify]);

  return (
    <MotionConfig reducedMotion="user">
      <AppContext.Provider
        value={{
          soundEnabled,
          toggleSound,
          playSound,
          user,
          refreshSession,
          logout,
          notify,
          secondsRemaining,
        }}
      >
        {children}

        {/* Toast Notification Stack */}
        <div className="fixed top-20 right-4 z-50 flex flex-col gap-2 pointer-events-none max-w-sm w-full px-2 sm:px-0">
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: -12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.96 }}
                transition={{ duration: 0.25 }}
                className="pointer-events-auto glass-panel rounded-2xl px-4 py-3 shadow-lg flex items-center gap-3 text-sm text-[#202020]"
              >
                {t.tone === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                ) : t.tone === "warning" ? (
                  <AlertTriangle className="w-4 h-4 text-[#C6A875] shrink-0" />
                ) : (
                  <Bell className="w-4 h-4 text-[#C6A875] shrink-0" />
                )}
                <span className="flex-1 font-medium leading-snug">{t.title}</span>
                <button
                  onClick={() =>
                    setToasts((prev) => prev.filter((item) => item.id !== t.id))
                  }
                  className="text-[#202020]/50 hover:text-[#202020]"
                  aria-label="Dismiss notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* 5-Minute Inactivity Warning Modal */}
        <AnimatePresence>
          {showExpiryWarning && user && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[70] bg-[#202020]/45 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 12 }}
                transition={{ duration: 0.25 }}
                className="bg-white rounded-3xl max-w-md w-full p-7 shadow-2xl border border-[#EAE5DC]"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#EAE5DC]/70 flex items-center justify-center mb-4">
                  <Clock className="w-6 h-6 text-[#C6A875]" />
                </div>
                <h3 className="font-serif-display text-2xl text-[#202020] mb-2">
                  Session Privacy Timeout
                </h3>
                <p className="text-sm text-[#202020]/70 leading-relaxed mb-5">
                  To protect your privacy, inactive sessions expire automatically
                  after 5 minutes. Your current session will end in{" "}
                  <span className="font-semibold text-[#202020]">
                    {secondsRemaining ?? 60}s
                  </span>
                  .
                </p>
                <div className="flex items-center gap-3">
                  <button
                    onClick={extendSession}
                    className="flex-1 bg-[#202020] text-[#F8F7F4] rounded-full py-3 px-5 text-sm font-medium hover:bg-[#333333] active:scale-[0.98] transition"
                  >
                    Stay Active
                  </button>
                  <button
                    onClick={logout}
                    className="rounded-full py-3 px-5 text-sm font-medium border border-[#EAE5DC] text-[#202020] hover:bg-[#EAE5DC]/50 transition"
                  >
                    End Session
                  </button>
                </div>
                <div className="mt-4 flex items-center gap-2 text-xs text-[#202020]/55">
                  <ShieldCheck className="w-4 h-4 text-[#C6A875]" />
                  <span>Privacy-first session protection enabled</span>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </AppContext.Provider>
    </MotionConfig>
  );
}
