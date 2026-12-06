# Atelier Reserve — Premium Booking Marketplace MVP

A full-stack, privacy-first local booking marketplace built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, and **SQLite (`node:sqlite`)**.

## Key Features

1. **Customer Homepage (`/`)**
   - Luxury editorial design (`#F8F7F4` warm off-white, `#202020` charcoal, `#EAE5DC` soft beige, `#C6A875` champagne gold).
   - Cinematic parallax hero section, horizontal category navigation (7 categories), live search, sorting (Popularity, Rating, Newest), Featured Houses, Popular Destinations, and Seasonal Privileges.
   - Optional subtle Web Audio API UI sound effects (default **OFF**, toggle in header).

2. **Shop Details & Gated Booking System (`/shops/[slug]`, `/bookings`)**
   - Interactive photo gallery + lightbox + custom-controlled HTML5 introduction video player.
   - Live database-backed performance stats (average rating, review count, total bookings, popularity rank).
   - Google Places API integration (`/api/shops/[id]/reviews`) when `GOOGLE_PLACES_API_KEY` and `google_place_id` are configured, with clearly-labeled demo fallback and Google attribution when not configured.
   - Booking workflow modal appears **only** after clicking **Book Now** (with mobile floating CTA).
   - Atomic double-booking prevention via SQLite `BEGIN IMMEDIATE` transactions and partial unique index (`idx_bookings_unique_active_slot`).
   - Privacy-first guest booking (no IC number, home address, birth date, or payment card storage) and automatic **5-minute inactivity session expiration** with a 60-second warning dialog.

3. **Admin Dashboard (`/admin`, `/admin/login`)**
   - Server-enforced RBAC with scrypt-hashed passwords and HTTP-only `SameSite=Lax` session cookies.
   - Shop CRUD, image/video uploads (`/api/admin/upload`), operating hours editor, listing active toggle.
   - Promotion creation, editing, validity dates, and one-click expired promotion purge.
   - Booking search, status management (`Pending`, `Confirmed`, `Rejected`, `Cancelled`, `Completed`), time slot blocking/unblocking, and live analytics charts.

## Environment Configuration

Copy `.env.example` to `.env.local` and adjust values before production deployment:

```bash
SESSION_SECRET=your-long-random-secret
ADMIN_EMAIL=admin@atelierreserve.com
ADMIN_PASSWORD=AtelierAdmin!2026
ADMIN_DISPLAY_NAME=Maison Director
GOOGLE_PLACES_API_KEY=
DATABASE_PATH=./data/marketplace.db
```

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.
To access the Admin Dashboard, visit `http://localhost:3000/admin/login` and sign in with the seeded administrator credentials configured in `.env.local`.

## Verification

```bash
npm run build
npm run test:security
```
