import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DEFAULT_OPERATING_HOURS } from "./constants";

const globalForDb = globalThis as unknown as {
  __atelierDb?: DatabaseSync;
  __atelierDbInitialized?: boolean;
};

function resolveDbPath(): string {
  const envPath = process.env.DATABASE_PATH;
  if (envPath && envPath.trim()) {
    return path.isAbsolute(envPath)
      ? envPath
      : path.join(process.cwd(), envPath);
  }
  const localDir = path.join(process.cwd(), "data");
  try {
    fs.mkdirSync(localDir, { recursive: true });
    fs.accessSync(localDir, fs.constants.W_OK);
    return path.join(localDir, "marketplace.db");
  } catch {
    return path.join(os.tmpdir(), "atelier-marketplace.db");
  }
}

function hashSeedPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function getDb(): DatabaseSync {
  if (!globalForDb.__atelierDb) {
    const dbPath = resolveDbPath();
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new DatabaseSync(dbPath);
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
    `);
    globalForDb.__atelierDb = db;
  }

  if (!globalForDb.__atelierDbInitialized) {
    initializeSchema(globalForDb.__atelierDb);
    seedDatabaseIfEmpty(globalForDb.__atelierDb);
    globalForDb.__atelierDbInitialized = true;
  }

  return globalForDb.__atelierDb;
}

function initializeSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      authentication_reference TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('customer', 'admin')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      session_id TEXT PRIMARY KEY,
      user_id TEXT,
      token_hash TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK(role IN ('guest', 'customer', 'admin')),
      display_name TEXT NOT NULL,
      last_activity_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shops (
      shop_id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      shop_name TEXT NOT NULL,
      short_description TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      location TEXT NOT NULL,
      contact_information TEXT NOT NULL,
      operating_hours TEXT NOT NULL,
      cover_image TEXT NOT NULL,
      gallery_images TEXT NOT NULL,
      introduction_video TEXT NOT NULL DEFAULT '',
      google_place_id TEXT NOT NULL DEFAULT '',
      rating REAL NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS services (
      service_id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL REFERENCES shops(shop_id) ON DELETE CASCADE,
      service_name TEXT NOT NULL,
      description TEXT NOT NULL,
      duration INTEGER NOT NULL,
      price REAL NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS promotions (
      promotion_id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL REFERENCES shops(shop_id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      discount TEXT NOT NULL,
      banner_image TEXT NOT NULL DEFAULT '',
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookings (
      booking_id TEXT PRIMARY KEY,
      booking_code TEXT NOT NULL UNIQUE,
      shop_id TEXT NOT NULL REFERENCES shops(shop_id) ON DELETE CASCADE,
      service_id TEXT REFERENCES services(service_id) ON DELETE SET NULL,
      customer_reference TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_contact TEXT NOT NULL DEFAULT '',
      booking_date TEXT NOT NULL,
      booking_time TEXT NOT NULL,
      booking_status TEXT NOT NULL CHECK(booking_status IN ('Pending', 'Confirmed', 'Rejected', 'Cancelled', 'Completed')),
      promotion_applied TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    -- Enforce atomic double-booking prevention at database level
    CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_unique_active_slot
      ON bookings(shop_id, booking_date, booking_time)
      WHERE booking_status IN ('Pending', 'Confirmed');

    CREATE INDEX IF NOT EXISTS idx_bookings_shop_date
      ON bookings(shop_id, booking_date);

    CREATE TABLE IF NOT EXISTS blocked_slots (
      block_id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL REFERENCES shops(shop_id) ON DELETE CASCADE,
      slot_date TEXT NOT NULL,
      slot_time TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT 'Reserved by venue',
      UNIQUE(shop_id, slot_date, slot_time)
    );

    CREATE TABLE IF NOT EXISTS reviews (
      review_id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL REFERENCES shops(shop_id) ON DELETE CASCADE,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL,
      review_date TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'google_places_demo'
    );
  `);
}

function seedDatabaseIfEmpty(db: DatabaseSync) {
  const adminEmail =
    process.env.ADMIN_EMAIL || "admin@atelierreserve.com";
  const adminPassword =
    process.env.ADMIN_PASSWORD || "AtelierAdmin!2026";
  const adminDisplay =
    process.env.ADMIN_DISPLAY_NAME || "Maison Director";

  const existingAdmin = db
    .prepare(`SELECT user_id FROM users WHERE role = 'admin' LIMIT 1`)
    .get();

  if (!existingAdmin) {
    db.prepare(
      `INSERT INTO users (user_id, display_name, authentication_reference, password_hash, role, created_at)
       VALUES (?, ?, ?, ?, 'admin', ?)`
    ).run(
      "user-admin-01",
      adminDisplay,
      adminEmail.toLowerCase(),
      hashSeedPassword(adminPassword),
      new Date().toISOString()
    );
  }

  // Seed distinct sample customer accounts for multi-account testing
  const sampleCustomers = [
    {
      id: "user-cust-01",
      name: "Elena Vance",
      email: "elena@example.com",
      pw: process.env.DEMO_CUSTOMER_PASSWORD || "Customer!2026",
    },
    {
      id: "user-cust-02",
      name: "Marcus Tan",
      email: "marcus@example.com",
      pw: process.env.DEMO_CUSTOMER_PASSWORD || "Customer!2026",
    },
  ];

  for (const cust of sampleCustomers) {
    const exists = db
      .prepare(`SELECT user_id FROM users WHERE LOWER(authentication_reference) = ? LIMIT 1`)
      .get(cust.email);
    if (!exists) {
      db.prepare(
        `INSERT INTO users (user_id, display_name, authentication_reference, password_hash, role, created_at)
         VALUES (?, ?, ?, ?, 'customer', ?)`
      ).run(
        cust.id,
        cust.name,
        cust.email,
        hashSeedPassword(cust.pw),
        new Date().toISOString()
      );
    }
  }

  const existingShopCount = db
    .prepare(`SELECT COUNT(*) AS cnt FROM shops`)
    .get() as { cnt: number };

  if (existingShopCount.cnt > 0) return;

  const now = new Date();
  const isoDay = (offsetDays: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  };

  const shops = [
    {
      shop_id: "shop-01",
      slug: "osteria-travertino",
      shop_name: "Osteria Travertino",
      short_description:
        "Candlelit architectural dining featuring seasonal wood-fired tasting menus.",
      description:
        "Set within a serene travertine courtyard, Osteria Travertino pairs modern Mediterranean hearth cooking with an intimate cellar selection. Private counter and courtyard reservations are curated for unhurried evening dining.",
      category: "Restaurants",
      location: "Mayfair District, Central",
      contact_information: "concierge@osteriatravertino.example • +1 (555) 210-4401",
      operating_hours: JSON.stringify({
        mon: { open: "17:00", close: "22:30", closed: false },
        tue: { open: "17:00", close: "22:30", closed: false },
        wed: { open: "17:00", close: "22:30", closed: false },
        thu: { open: "17:00", close: "23:00", closed: false },
        fri: { open: "12:00", close: "23:30", closed: false },
        sat: { open: "12:00", close: "23:30", closed: false },
        sun: { open: "12:00", close: "21:30", closed: false },
      }),
      cover_image: "/images/shops/restaurant-cover.jpg",
      gallery_images: JSON.stringify([
        "/images/shops/restaurant-cover.jpg",
        "/images/shops/hero-atelier.jpg",
        "/images/shops/others-cover.jpg",
      ]),
      introduction_video: "/videos/restaurant-intro.mp4",
      is_featured: 1,
      created_at: isoDay(-35),
      services: [
        {
          service_id: "srv-01a",
          service_name: "Chef's Tasting Table (2 Guests)",
          description: "Seven-course seasonal hearth tasting menu with sommelier pairing option.",
          duration: 120,
          price: 185,
        },
        {
          service_id: "srv-01b",
          service_name: "Courtyard Dinner Reservation",
          description: "A la carte candlelit dining in our travertine garden terrace.",
          duration: 90,
          price: 60,
        },
        {
          service_id: "srv-01c",
          service_name: "Private Cellar Aperitivo",
          description: "Curated artisanal boards and reserve vintages for small gatherings.",
          duration: 60,
          price: 95,
        },
      ],
      promotions: [
        {
          promotion_id: "promo-01",
          title: "Twilight Tasting Privilege",
          description: "Complimentary champagne aperitif and 15% privilege on early evening tasting seatings.",
          discount: "15% OFF",
          banner_image: "/images/shops/restaurant-cover.jpg",
          start_date: isoDay(-5),
          end_date: isoDay(30),
        },
      ],
      reviews: [
        {
          author_name: "Elena V.",
          rating: 5,
          comment: "Remarkable calm atmosphere. The travertine dining room feels like an art gallery and the smoked sea bass was unforgettable.",
          review_date: isoDay(-4),
        },
        {
          author_name: "Marcus T.",
          rating: 5,
          comment: "Seamless reservation experience and attentive pacing throughout all seven courses.",
          review_date: isoDay(-12),
        },
        {
          author_name: "Sora K.",
          rating: 4,
          comment: "Warm lighting, acoustics are balanced even when full. Worth booking the counter seats.",
          review_date: isoDay(-19),
        },
      ],
    },
    {
      shop_id: "shop-02",
      slug: "maison-kuro-barber",
      shop_name: "Maison Kuro Grooming",
      short_description:
        "Precision Japanese-inspired barbering, hot-towel shaves, and scalp rituals.",
      description:
        "Maison Kuro elevates daily grooming into a quiet architectural ritual. Master barbers combine scissor-over-comb tailoring, steamed botanical towels, and cedarwood aromatics in private oak stations.",
      category: "Barbershop",
      location: "Soho Arts Quarter",
      contact_information: "desk@maisonkuro.example • +1 (555) 210-4402",
      operating_hours: JSON.stringify(DEFAULT_OPERATING_HOURS),
      cover_image: "/images/shops/barbershop-cover.jpg",
      gallery_images: JSON.stringify([
        "/images/shops/barbershop-cover.jpg",
        "/images/shops/hero-atelier.jpg",
      ]),
      introduction_video: "/videos/barbershop-intro.mp4",
      is_featured: 1,
      created_at: isoDay(-28),
      services: [
        {
          service_id: "srv-02a",
          service_name: "Signature Tailored Cut & Wash",
          description: "Consultation, precision scissor & taper cut, detox scalp rinse, and matte finish.",
          duration: 45,
          price: 75,
        },
        {
          service_id: "srv-02b",
          service_name: "Kuro Executive Ritual",
          description: "Bespoke haircut, straight-razor hot towel shave, and cooling jade eye treatment.",
          duration: 75,
          price: 120,
        },
      ],
      promotions: [
        {
          promotion_id: "promo-02",
          title: "First Visit Grooming Suite",
          description: "Enjoy 20% off your inaugural Kuro Executive Ritual Monday through Thursday.",
          discount: "20% OFF",
          banner_image: "/images/shops/barbershop-cover.jpg",
          start_date: isoDay(-3),
          end_date: isoDay(25),
        },
      ],
      reviews: [
        {
          author_name: "Julian R.",
          rating: 5,
          comment: "Best fade and scissor work in town. Zero rush, serene playlist, immaculate chairs.",
          review_date: isoDay(-2),
        },
        {
          author_name: "Daniel H.",
          rating: 5,
          comment: "The hot-towel cedarwood shave resets your whole week.",
          review_date: isoDay(-9),
        },
      ],
    },
    {
      shop_id: "shop-03",
      slug: "lumiere-botanical-salon",
      shop_name: "Lumiere Botanical Salon",
      short_description:
        "Sculptural hair artistry, organic colour glazing, and restorative head spa.",
      description:
        "Bathed in diffused limestone daylight, Lumiere Botanical Salon specializes in effortless architectural cuts, ammonia-free botanical glossing, and Tokyo-style micro-mist scalp therapy.",
      category: "Salon",
      location: "Belgravia Terrace",
      contact_information: "atelier@lumieresalon.example • +1 (555) 210-4403",
      operating_hours: JSON.stringify(DEFAULT_OPERATING_HOURS),
      cover_image: "/images/shops/salon-cover.jpg",
      gallery_images: JSON.stringify([
        "/images/shops/salon-cover.jpg",
        "/images/shops/healthcare-cover.jpg",
      ]),
      introduction_video: "/videos/salon-intro.mp4",
      is_featured: 1,
      created_at: isoDay(-21),
      services: [
        {
          service_id: "srv-03a",
          service_name: "Editorial Cut & Blow-Dry",
          description: "Bespoke consultation, dry-cut sculpting, and signature silk blowout.",
          duration: 60,
          price: 110,
        },
        {
          service_id: "srv-03b",
          service_name: "Botanical Head Spa (60 min)",
          description: "Micro-mist steam infusion, aromatic meridian massage, and amino mask.",
          duration: 60,
          price: 145,
        },
      ],
      promotions: [
        {
          promotion_id: "promo-03",
          title: "Botanical Gloss Upgrade",
          description: "Complimentary amino silk gloss treatment with any Editorial Cut booking.",
          discount: "FREE GLOSS",
          banner_image: "/images/shops/salon-cover.jpg",
          start_date: isoDay(-7),
          end_date: isoDay(20),
        },
      ],
      reviews: [
        {
          author_name: "Camille D.",
          rating: 5,
          comment: "The head spa suite is heavenly. My hair felt weightless and luminous for weeks.",
          review_date: isoDay(-3),
        },
        {
          author_name: "Nadia L.",
          rating: 5,
          comment: "Finally a salon that listens and delivers quiet luxury without noisy dryers.",
          review_date: isoDay(-11),
        },
      ],
    },
    {
      shop_id: "shop-04",
      slug: "atelier-velo-detailing",
      shop_name: "Atelier Velo Concierge",
      short_description:
        "Museum-grade ceramic coating, paint correction, and white-glove cabin care.",
      description:
        "Engineered for collectors and daily drivers alike, Atelier Velo delivers multi-stage paint correction, self-healing PPF, and pH-neutral interior leather conditioning in an inspection-lit studio.",
      category: "Car Service",
      location: "Harbour Industrial Loft",
      contact_information: "studio@ateliervelo.example • +1 (555) 210-4404",
      operating_hours: JSON.stringify({
        mon: { open: "08:30", close: "18:30", closed: false },
        tue: { open: "08:30", close: "18:30", closed: false },
        wed: { open: "08:30", close: "18:30", closed: false },
        thu: { open: "08:30", close: "18:30", closed: false },
        fri: { open: "08:30", close: "18:30", closed: false },
        sat: { open: "09:00", close: "16:00", closed: false },
        sun: { open: "09:00", close: "16:00", closed: true },
      }),
      cover_image: "/images/shops/car-service-cover.jpg",
      gallery_images: JSON.stringify([
        "/images/shops/car-service-cover.jpg",
        "/images/shops/hero-atelier.jpg",
      ]),
      introduction_video: "/videos/car-intro.mp4",
      is_featured: 0,
      created_at: isoDay(-16),
      services: [
        {
          service_id: "srv-04a",
          service_name: "Signature Two-Stage Detail",
          description: "Decontamination wash, single-stage gloss polish, and matte leather nourishment.",
          duration: 180,
          price: 260,
        },
        {
          service_id: "srv-04b",
          service_name: "Express Concierge Refresh",
          description: "Foam hand wash, wheel barrel detailing, and interior ozone sanitization.",
          duration: 60,
          price: 85,
        },
      ],
      promotions: [
        {
          promotion_id: "promo-04",
          title: "Ceramic Shield Seasonal Offer",
          description: "Save 10% on Signature Two-Stage Detail plus complimentary hydrophobic glass coat.",
          discount: "10% OFF",
          banner_image: "/images/shops/car-service-cover.jpg",
          start_date: isoDay(-2),
          end_date: isoDay(40),
        },
      ],
      reviews: [
        {
          author_name: "Arthur B.",
          rating: 5,
          comment: "Swirl marks completely gone. They treat every vehicle like concours heritage.",
          review_date: isoDay(-6),
        },
        {
          author_name: "Kenji M.",
          rating: 4,
          comment: "Punctual handover, crisp studio lighting to inspect the finish before leaving.",
          review_date: isoDay(-14),
        },
      ],
    },
    {
      shop_id: "shop-05",
      slug: "serenity-longevity-clinic",
      shop_name: "Serenity Longevity Suite",
      short_description:
        "Preventive diagnostics, holistic physiotherapy, and restorative aesthetics.",
      description:
        "Designed like a tranquil sanctuary rather than a clinic, Serenity Longevity Suite offers private preventive wellness consultations, spinal mobility sessions, and non-invasive skin rejuvenation.",
      category: "Healthcare",
      location: "Botanic Avenue",
      contact_information: "care@serenitysuite.example • +1 (555) 210-4405",
      operating_hours: JSON.stringify({
        mon: { open: "08:00", close: "19:00", closed: false },
        tue: { open: "08:00", close: "19:00", closed: false },
        wed: { open: "08:00", close: "19:00", closed: false },
        thu: { open: "08:00", close: "19:00", closed: false },
        fri: { open: "08:00", close: "18:00", closed: false },
        sat: { open: "09:00", close: "15:00", closed: false },
        sun: { open: "09:00", close: "15:00", closed: true },
      }),
      cover_image: "/images/shops/healthcare-cover.jpg",
      gallery_images: JSON.stringify([
        "/images/shops/healthcare-cover.jpg",
        "/images/shops/salon-cover.jpg",
      ]),
      introduction_video: "/videos/healthcare-intro.mp4",
      is_featured: 1,
      created_at: isoDay(-11),
      services: [
        {
          service_id: "srv-05a",
          service_name: "Comprehensive Mobility & Posture Assessment",
          description: "45-minute 1-on-1 physiotherapy evaluation with personalized recovery plan.",
          duration: 45,
          price: 130,
        },
        {
          service_id: "srv-05b",
          service_name: "Executive Wellness Consultation",
          description: "Preventive longevity screening review and lifestyle optimization briefing.",
          duration: 60,
          price: 190,
        },
      ],
      promotions: [],
      reviews: [
        {
          author_name: "Dr. Hannah W.",
          rating: 5,
          comment: "Zero clinical anxiety. Thoughtful clinicians and truly private suites.",
          review_date: isoDay(-5),
        },
        {
          author_name: "Oliver P.",
          rating: 5,
          comment: "Privacy-first check-in was refreshing—minimal data, zero waiting room crowd.",
          review_date: isoDay(-10),
        },
      ],
    },
    {
      shop_id: "shop-06",
      slug: "solstice-padel-pavilion",
      shop_name: "Solstice Padel & Racquet Club",
      short_description:
        "Architectural glass-walled padel courts, private coaching, and recovery lounge.",
      description:
        "Solstice combines championship-grade panoramic padel courts with Nordic timber architecture, private pro coaching clinics, and an espresso & cold-plunge recovery pavilion.",
      category: "Sports & Recreation",
      location: "Riverfront Parklands",
      contact_information: "courts@solsticeclub.example • +1 (555) 210-4406",
      operating_hours: JSON.stringify({
        mon: { open: "07:00", close: "22:00", closed: false },
        tue: { open: "07:00", close: "22:00", closed: false },
        wed: { open: "07:00", close: "22:00", closed: false },
        thu: { open: "07:00", close: "22:00", closed: false },
        fri: { open: "07:00", close: "22:00", closed: false },
        sat: { open: "07:00", close: "22:00", closed: false },
        sun: { open: "08:00", close: "20:00", closed: false },
      }),
      cover_image: "/images/shops/sports-cover.jpg",
      gallery_images: JSON.stringify([
        "/images/shops/sports-cover.jpg",
        "/images/shops/hero-atelier.jpg",
      ]),
      introduction_video: "/videos/sports-intro.mp4",
      is_featured: 0,
      created_at: isoDay(-7),
      services: [
        {
          service_id: "srv-06a",
          service_name: "Panoramic Court Booking (60 min)",
          description: "Private indoor-outdoor court rental including carbon rackets and fresh balls.",
          duration: 60,
          price: 68,
        },
        {
          service_id: "srv-06b",
          service_name: "Private Pro Coaching Session",
          description: "One-on-one tactical and footwork clinic with former tour coach.",
          duration: 60,
          price: 115,
        },
      ],
      promotions: [
        {
          promotion_id: "promo-06",
          title: "Morning Sunlit Court Pass",
          description: "25% privilege on all weekday court bookings before 11:00 AM.",
          discount: "25% OFF",
          banner_image: "/images/shops/sports-cover.jpg",
          start_date: isoDay(-4),
          end_date: isoDay(45),
        },
      ],
      reviews: [
        {
          author_name: "Lucas G.",
          rating: 5,
          comment: "Lighting and court surface are world-class. Changing suites feel like a boutique hotel.",
          review_date: isoDay(-1),
        },
        {
          author_name: "Maya S.",
          rating: 5,
          comment: "Booked in 30 seconds and walked straight onto Court 2.",
          review_date: isoDay(-8),
        },
      ],
    },
    {
      shop_id: "shop-07",
      slug: "atelier-sillage-studio",
      shop_name: "Atelier Sillage Perfumery",
      short_description:
        "Private bespoke fragrance blending and vinyl acoustic listening sessions.",
      description:
        "An intimate sensory house where perfumers guide guests through rare botanical absolutes, resinous woods, and citrus distillations to compose a numbered 50ml signature flacon.",
      category: "Others",
      location: "Old Town Arcade",
      contact_information: "house@ateliersillage.example • +1 (555) 210-4407",
      operating_hours: JSON.stringify({
        mon: { open: "11:00", close: "20:00", closed: true },
        tue: { open: "11:00", close: "20:00", closed: false },
        wed: { open: "11:00", close: "20:00", closed: false },
        thu: { open: "11:00", close: "21:00", closed: false },
        fri: { open: "11:00", close: "21:00", closed: false },
        sat: { open: "10:00", close: "21:00", closed: false },
        sun: { open: "11:00", close: "18:00", closed: false },
      }),
      cover_image: "/images/shops/others-cover.jpg",
      gallery_images: JSON.stringify([
        "/images/shops/others-cover.jpg",
        "/images/shops/restaurant-cover.jpg",
      ]),
      introduction_video: "/videos/others-intro.mp4",
      is_featured: 0,
      created_at: isoDay(-3),
      services: [
        {
          service_id: "srv-07a",
          service_name: "Bespoke Perfume Composition",
          description: "90-minute private olfactory consultation with custom 50ml glass flacon.",
          duration: 90,
          price: 210,
        },
        {
          service_id: "srv-07b",
          service_name: "Scent & Vinyl Discovery Flight",
          description: "Guided tasting of six house extraits paired with curated ambient vinyl.",
          duration: 45,
          price: 45,
        },
      ],
      promotions: [
        {
          promotion_id: "promo-07",
          title: "Archival Travel Atomizer Gift",
          description: "Complimentary brushed-brass 10ml travel atomizer with every bespoke composition.",
          discount: "GIFT INCLUDED",
          banner_image: "/images/shops/others-cover.jpg",
          start_date: isoDay(-1),
          end_date: isoDay(21),
        },
        {
          promotion_id: "promo-07-expired",
          title: "Autumn Harvest Preview (Expired)",
          description: "Past seasonal launch offer kept in archive for admin cleanup demo.",
          discount: "15% OFF",
          banner_image: "/images/shops/others-cover.jpg",
          start_date: isoDay(-40),
          end_date: isoDay(-5),
        },
      ],
      reviews: [
        {
          author_name: "Clara N.",
          rating: 5,
          comment: "A truly memorable afternoon. Walking away with my own numbered formula felt magical.",
          review_date: isoDay(-2),
        },
      ],
    },
  ];

  const insertShop = db.prepare(
    `INSERT INTO shops (
      shop_id, slug, shop_name, short_description, description, category, location,
      contact_information, operating_hours, cover_image, gallery_images,
      introduction_video, google_place_id, rating, review_count, is_featured, is_active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  );

  const insertService = db.prepare(
    `INSERT INTO services (service_id, shop_id, service_name, description, duration, price, is_active)
     VALUES (?, ?, ?, ?, ?, ?, 1)`
  );

  const insertPromo = db.prepare(
    `INSERT INTO promotions (promotion_id, shop_id, title, description, discount, banner_image, start_date, end_date, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  );

  const insertReview = db.prepare(
    `INSERT INTO reviews (review_id, shop_id, author_name, rating, comment, review_date, source)
     VALUES (?, ?, ?, ?, ?, ?, 'google_places_demo')`
  );

  for (const s of shops) {
    const avg =
      s.reviews.reduce((sum, r) => sum + r.rating, 0) / s.reviews.length;
    insertShop.run(
      s.shop_id,
      s.slug,
      s.shop_name,
      s.short_description,
      s.description,
      s.category,
      s.location,
      s.contact_information,
      s.operating_hours,
      s.cover_image,
      s.gallery_images,
      s.introduction_video,
      "",
      Number(avg.toFixed(1)),
      s.reviews.length,
      s.is_featured,
      s.created_at
    );

    for (const srv of s.services) {
      insertService.run(
        srv.service_id,
        s.shop_id,
        srv.service_name,
        srv.description,
        srv.duration,
        srv.price
      );
    }

    for (const p of s.promotions) {
      insertPromo.run(
        p.promotion_id,
        s.shop_id,
        p.title,
        p.description,
        p.discount,
        p.banner_image,
        p.start_date,
        p.end_date,
        now.toISOString()
      );
    }

    s.reviews.forEach((rev, idx) => {
      insertReview.run(
        `rev-${s.shop_id}-${idx + 1}`,
        s.shop_id,
        rev.author_name,
        rev.rating,
        rev.comment,
        rev.review_date
      );
    });
  }

  // Seed realistic booking history & upcoming bookings across shops so popularity & analytics are grounded in real DB data
  const seedBookings = [
    {
      code: "AR-9012A",
      shop_id: "shop-01",
      service_id: "srv-01a",
      name: "Claire M.",
      contact: "claire@example.com",
      date: isoDay(-4),
      time: "19:00",
      status: "Completed",
      promo: "Twilight Tasting Privilege",
    },
    {
      code: "AR-9013B",
      shop_id: "shop-01",
      service_id: "srv-01b",
      name: "Henrik S.",
      contact: "+1 555-0192",
      date: isoDay(-2),
      time: "20:00",
      status: "Completed",
      promo: "",
    },
    {
      code: "AR-9014C",
      shop_id: "shop-01",
      service_id: "srv-01a",
      name: "Amara K.",
      contact: "amara@example.com",
      date: isoDay(1),
      time: "19:00",
      status: "Confirmed",
      promo: "Twilight Tasting Privilege",
    },
    {
      code: "AR-9015D",
      shop_id: "shop-01",
      service_id: "srv-01c",
      name: "Devon L.",
      contact: "",
      date: isoDay(2),
      time: "18:00",
      status: "Pending",
      promo: "",
    },
    {
      code: "AR-9016E",
      shop_id: "shop-02",
      service_id: "srv-02b",
      name: "Theo P.",
      contact: "theo@example.com",
      date: isoDay(-3),
      time: "14:00",
      status: "Completed",
      promo: "First Visit Grooming Suite",
    },
    {
      code: "AR-9017F",
      shop_id: "shop-02",
      service_id: "srv-02a",
      name: "Liam N.",
      contact: "+1 555-0148",
      date: isoDay(1),
      time: "11:00",
      status: "Confirmed",
      promo: "",
    },
    {
      code: "AR-9018G",
      shop_id: "shop-02",
      service_id: "srv-02b",
      name: "Noah G.",
      contact: "",
      date: isoDay(1),
      time: "15:00",
      status: "Pending",
      promo: "",
    },
    {
      code: "AR-9019H",
      shop_id: "shop-03",
      service_id: "srv-03b",
      name: "Sophia R.",
      contact: "sophia@example.com",
      date: isoDay(-1),
      time: "13:00",
      status: "Completed",
      promo: "Botanical Gloss Upgrade",
    },
    {
      code: "AR-9020J",
      shop_id: "shop-03",
      service_id: "srv-03a",
      name: "Isabelle C.",
      contact: "isa@example.com",
      date: isoDay(2),
      time: "11:00",
      status: "Confirmed",
      promo: "",
    },
    {
      code: "AR-9021K",
      shop_id: "shop-04",
      service_id: "srv-04a",
      name: "Victor Z.",
      contact: "+1 555-0188",
      date: isoDay(-2),
      time: "10:00",
      status: "Completed",
      promo: "Ceramic Shield Seasonal Offer",
    },
    {
      code: "AR-9022L",
      shop_id: "shop-05",
      service_id: "srv-05a",
      name: "Grace Y.",
      contact: "grace@example.com",
      date: isoDay(1),
      time: "10:00",
      status: "Confirmed",
      promo: "",
    },
    {
      code: "AR-9023M",
      shop_id: "shop-06",
      service_id: "srv-06a",
      name: "Mateo F.",
      contact: "",
      date: isoDay(0),
      time: "17:00",
      status: "Confirmed",
      promo: "",
    },
    {
      code: "AR-9024N",
      shop_id: "shop-07",
      service_id: "srv-07a",
      name: "Evelyn Q.",
      contact: "evelyn@example.com",
      date: isoDay(3),
      time: "14:00",
      status: "Pending",
      promo: "Archival Travel Atomizer Gift",
    },
  ];

  const insertBooking = db.prepare(
    `INSERT INTO bookings (
      booking_id, booking_code, shop_id, service_id, customer_reference,
      customer_name, customer_contact, booking_date, booking_time,
      booking_status, promotion_applied, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  seedBookings.forEach((b, i) => {
    insertBooking.run(
      `bk-seed-${i + 1}`,
      b.code,
      b.shop_id,
      b.service_id,
      `guest-seed-${i + 1}`,
      b.name,
      b.contact,
      b.date,
      b.time,
      b.status,
      b.promo,
      "Seeded reservation record",
      new Date(now.getTime() - (14 - i) * 6 * 60 * 60 * 1000).toISOString()
    );
  });
}
