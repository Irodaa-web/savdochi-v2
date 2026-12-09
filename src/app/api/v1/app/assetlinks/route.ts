import { NextResponse } from "next/server";
import { ANDROID_PACKAGE } from "@/lib/appLinks";

export const dynamic = "force-dynamic";

/**
 * /.well-known/assetlinks.json — Android: saytdagi havolalar ilovada ochilishi (App Links).
 * Vercel: ANDROID_CERT_SHA256 — Play Console → App integrity → "App signing key certificate" SHA-256 (vergul bilan bir nechta).
 */
export async function GET() {
  const prints = (process.env.ANDROID_CERT_SHA256 ?? "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (!prints.length) return NextResponse.json([], { status: 404 });
  return NextResponse.json([
    { relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: process.env.ANDROID_PACKAGE?.trim() || ANDROID_PACKAGE, sha256_cert_fingerprints: prints } },
  ]);
}
