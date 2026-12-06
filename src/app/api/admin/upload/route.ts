import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
};

const ALLOWED_VIDEO_TYPES: Record<string, string> = {
  "video/mp4": ".mp4",
  "video/webm": ".webm",
};

const MAX_IMAGE_BYTES = 6 * 1024 * 1024; // 6 MB
const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB

export async function POST(req: NextRequest) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No file provided." },
        { status: 400 }
      );
    }

    const mime = file.type;
    const isImage = mime in ALLOWED_IMAGE_TYPES;
    const isVideo = mime in ALLOWED_VIDEO_TYPES;

    if (!isImage && !isVideo) {
      return NextResponse.json(
        {
          error:
            "Unsupported file type. Allowed: JPEG, PNG, WebP, AVIF images or MP4, WebM videos.",
        },
        { status: 400 }
      );
    }

    const maxBytes = isImage ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
    if (file.size > maxBytes) {
      return NextResponse.json(
        {
          error: `File too large. Maximum size is ${
            isImage ? "6MB" : "25MB"
          }.`,
        },
        { status: 400 }
      );
    }

    const ext = isImage
      ? ALLOWED_IMAGE_TYPES[mime]
      : ALLOWED_VIDEO_TYPES[mime];
    const safeName = `${isImage ? "img" : "vid"}-${crypto.randomUUID()}${ext}`;
    const uploadDir = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(uploadDir, { recursive: true });

    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(path.join(uploadDir, safeName), buffer);

    return NextResponse.json({
      ok: true,
      url: `/uploads/${safeName}`,
      mediaType: isImage ? "image" : "video",
    });
  } catch {
    return NextResponse.json(
      { error: "File upload failed." },
      { status: 500 }
    );
  }
}
