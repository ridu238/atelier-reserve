import { NextRequest, NextResponse } from "next/server";
import { storeGetShopReviews } from "@/lib/store";

interface ReviewItem {
  review_id: string;
  author_name: string;
  rating: number;
  comment: string;
  review_date: string;
  source: string;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const data = await storeGetShopReviews(id);

  if (!data) {
    return NextResponse.json({ error: "Shop not found." }, { status: 404 });
  }

  const { shop, reviews } = data;
  const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim();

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
        const gData = (await response.json()) as {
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

        const googleReviews: ReviewItem[] = (gData.reviews || []).map(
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
          average_rating: gData.rating ?? shop.rating,
          total_reviews: gData.userRatingCount ?? googleReviews.length,
          reviews: googleReviews,
        });
      }
    } catch {
      // Fallback gracefully
    }
  }

  return NextResponse.json({
    mode: "demo_fallback",
    attribution:
      "Google Maps Review Preview (Demo Data — configure GOOGLE_PLACES_API_KEY & Place ID for live Google Places API reviews)",
    average_rating: shop.rating,
    total_reviews: shop.review_count || reviews.length,
    reviews,
  });
}
