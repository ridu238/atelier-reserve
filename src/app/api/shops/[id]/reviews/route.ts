import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

interface ReviewItem {
  review_id: string;
  author_name: string;
  rating: number;
  comment: string;
  review_date: string;
  source: "google_places_api" | "google_places_demo" | "local";
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();

  const shop = db
    .prepare(
      `SELECT shop_id, shop_name, google_place_id, rating, review_count
       FROM shops WHERE (shop_id = ? OR slug = ?) AND is_active = 1 LIMIT 1`
    )
    .get(id, id) as
    | {
        shop_id: string;
        shop_name: string;
        google_place_id: string;
        rating: number;
        review_count: number;
      }
    | undefined;

  if (!shop) {
    return NextResponse.json({ error: "Shop not found." }, { status: 404 });
  }

  const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim();

  // Official Google Places API (New) integration when API key and Place ID are configured
  if (apiKey && shop.google_place_id) {
    try {
      const response = await fetch(
        `https://places.googleapis.com/v1/places/${encodeURIComponent(
          shop.google_place_id
        )}`,
        {
          headers: {
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask":
              "rating,userRatingCount,reviews.authorAttribution,reviews.rating,reviews.text,reviews.relativePublishTimeDescription,reviews.publishTime",
          },
          next: { revalidate: 3600 },
        }
      );

      if (response.ok) {
        const data = (await response.json()) as {
          rating?: number;
          userRatingCount?: number;
          reviews?: Array<{
            authorAttribution?: { displayName?: string };
            rating?: number;
            text?: { text?: string };
            relativePublishTimeDescription?: string;
            publishTime?: string;
          }>;
        };

        const googleReviews: ReviewItem[] = (data.reviews || []).map(
          (r, idx) => ({
            review_id: `gp-${idx}`,
            author_name: r.authorAttribution?.displayName || "Google User",
            rating: r.rating || 5,
            comment: r.text?.text || "",
            review_date:
              r.relativePublishTimeDescription ||
              (r.publishTime ? r.publishTime.slice(0, 10) : ""),
            source: "google_places_api",
          })
        );

        return NextResponse.json({
          mode: "live_google_places",
          attribution: "Reviews powered by Google Maps",
          average_rating: data.rating ?? shop.rating,
          total_reviews: data.userRatingCount ?? googleReviews.length,
          reviews: googleReviews,
        });
      }
    } catch {
      // Fall through cleanly to local/demo fallback on network or quota issues
    }
  }

  // Graceful fallback to database-stored demo / local reviews
  const localRows = db
    .prepare(
      `SELECT review_id, author_name, rating, comment, review_date, source
       FROM reviews WHERE shop_id = ? ORDER BY review_date DESC`
    )
    .all(shop.shop_id) as unknown as ReviewItem[];

  return NextResponse.json({
    mode: "demo_fallback",
    attribution:
      "Google Maps Review Preview (Demo Data — configure GOOGLE_PLACES_API_KEY & Place ID for live Google Places API reviews)",
    average_rating: shop.rating,
    total_reviews: shop.review_count || localRows.length,
    reviews: localRows,
  });
}
