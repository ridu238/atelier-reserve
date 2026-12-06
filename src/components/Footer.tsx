import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-[#EAE5DC] bg-[#F8F7F4] mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-full bg-[#202020] text-[#C6A875] flex items-center justify-center font-serif-display">
                A
              </span>
              <span className="font-serif-display text-xl text-[#202020]">
                Atelier Reserve
              </span>
            </div>
            <p className="text-sm text-[#202020]/65 max-w-md leading-relaxed">
              Curated local venues, architectural hospitality, and private
              appointment booking built with strict privacy-first principles.
            </p>
            <div className="inline-flex items-center gap-2 text-xs text-[#202020]/70 bg-[#EAE5DC]/60 px-3 py-1.5 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5 text-[#C6A875]" />
              <span>Minimal data collection • 5-minute session auto-lock</span>
            </div>
          </div>

          <div className="space-y-2.5 text-sm">
            <p className="text-xs uppercase tracking-[0.18em] text-[#202020]/45 font-semibold">
              Explore
            </p>
            <ul className="space-y-2 text-[#202020]/75">
              <li>
                <Link href="/#discover" className="hover:text-[#202020] transition">
                  All Curated Venues
                </Link>
              </li>
              <li>
                <Link href="/#promotions" className="hover:text-[#202020] transition">
                  Seasonal Privileges
                </Link>
              </li>
              <li>
                <Link href="/bookings" className="hover:text-[#202020] transition">
                  Digital Receipt Lookup
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-sm">
            <p className="text-xs uppercase tracking-[0.18em] text-[#202020]/45 font-semibold">
              Partners
            </p>
            <ul className="space-y-2 text-[#202020]/75">
              <li>
                <Link href="/admin/login" className="hover:text-[#202020] transition">
                  Admin Console
                </Link>
              </li>
              <li className="text-xs text-[#202020]/55 leading-relaxed">
                Google Maps reviews powered by official Places API where
                configured; demo dataset clearly labeled otherwise.
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#EAE5DC] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#202020]/50">
          <span>© {new Date().getFullYear()} Atelier Reserve. All rights reserved.</span>
          <span>Privacy-first booking architecture • No payment card storage</span>
        </div>
      </div>
    </footer>
  );
}
