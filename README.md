# Atelier Reserve — Premium Booking Marketplace MVP

A full-stack, privacy-first local booking marketplace built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, and **Firebase Cloud Firestore** (with automatic local SQLite fallback).

- **Live Netlify Site:** https://atelier-reserve.netlify.app
- **Firebase Project:** `micro-business-booking` (Firestore Standard Edition)

## Key Features

1. **Unified Entry Login & Account Isolation (`/login`)**
   - Verifies both **Customer** and **Administrator** accounts on entry.
   - Supports multiple independent customer accounts (`/api/auth/register`) with per-account isolated booking history and digital receipts.
   - Automatic **5-minute inactivity session timeout** with a 60-second warning modal.

2. **Customer Homepage (`/`)**
   - Parallax hero, horizontal category navigation (7 categories), live search, sorting (Popularity, Rating, Newest), Featured Houses, Popular Destinations, and Seasonal Privileges.
   - Optional subtle Web Audio API UI sound effects (default **OFF**).

3. **Shop Details & Gated Booking System (`/shops/[slug]`, `/bookings`)**
   - Photo gallery + lightbox, custom-controlled MP4 introduction video player, live performance metrics, operating hours, and Google Places API reviews (`/api/shops/[id]/reviews`) with clearly-labeled demo fallback.
   - Booking modal appears **only** after clicking **Book Now**.
   - Atomic double-booking prevention using Firestore `runTransaction` (`slot_locks`) or SQLite `BEGIN IMMEDIATE` + unique partial index.

4. **Admin Dashboard (`/admin`, `/admin/login`)**
   - Server-enforced RBAC with scrypt-hashed passwords and HTTP-only `SameSite=Lax` session cookies.
   - Shop CRUD, image/video uploads, operating hours editor, promotion creation/cleanup, booking management, time slot blocking/unblocking, and live analytics charts.

## Netlify + Firebase Environment Variables

In Netlify (**Project configuration > Environment variables**, scopes: **Builds** and **Functions**):

```bash
SESSION_SECRET=<long-random-secret>
ADMIN_EMAIL=admin@atelierreserve.com
ADMIN_PASSWORD=<your-admin-password>
ADMIN_DISPLAY_NAME=Maison Director

# From Firebase Console > Project Settings > Service accounts > Generate new private key
FIREBASE_PROJECT_ID=micro-business-booking
FIREBASE_CLIENT_EMAIL=<firebase-adminsdk-...@micro-business-booking.iam.gserviceaccount.com>
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

After saving environment variables in Netlify, trigger a redeploy so Next.js routes connect to Cloud Firestore (`GET /api/health` will report `"backend": "firestore"`).

## Deploying Firestore Rules & Indexes

```bash
npx -y firebase-tools@latest deploy --only firestore --project micro-business-booking
```
