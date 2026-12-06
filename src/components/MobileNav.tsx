"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Receipt, Shield, Sparkles } from "lucide-react";
import { useApp } from "./AppProviders";

export function MobileNav() {
  const pathname = usePathname();
  const { playSound } = useApp();

  const items = [
    { href: "/", label: "Discover", icon: Compass },
    { href: "/#promotions", label: "Offers", icon: Sparkles },
    { href: "/bookings", label: "Bookings", icon: Receipt },
    { href: "/admin", label: "Admin", icon: Shield },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 glass-panel border-t border-[#EAE5DC] px-3 py-2">
      <div className="grid grid-cols-4 gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href.replace("/#", "/"));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => playSound("click")}
              className={`flex flex-col items-center justify-center py-1.5 rounded-2xl text-[11px] font-medium transition ${
                active
                  ? "text-[#202020] bg-[#EAE5DC]/75"
                  : "text-[#202020]/60"
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
