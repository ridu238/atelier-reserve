import type { Metadata } from "next";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/components/AppProviders";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { MobileNav } from "@/components/MobileNav";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Atelier Reserve — Curated Local Experiences & Private Bookings",
  description:
    "Discover curated restaurants, bespoke barbershops, botanical salons, automotive ateliers, wellness suites, and private clubs. Privacy-first instant reservations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${playfair.variable}`}
    >
      <body className="min-h-screen flex flex-col bg-[#F8F7F4] text-[#202020] selection:bg-[#C6A875]/30">
        <AppProviders>
          <Header />
          <main className="flex-1 pb-28 md:pb-0">{children}</main>
          <Footer />
          <MobileNav />
        </AppProviders>
      </body>
    </html>
  );
}
