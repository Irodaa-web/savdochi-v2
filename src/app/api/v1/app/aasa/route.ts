import { NextResponse } from "next/server";
import { IOS_BUNDLE_ID } from "@/lib/appLinks";

export const dynamic = "force-dynamic";

/**
 * /.well-known/apple-app-site-association — iPhone: saytdagi havolalar ilovada ochilishi (Universal Links).
 * Vercel: APPLE_TEAM_ID — Apple Developer → Membership → Team ID.
 */
export async function GET() {
  const team = process.env.APPLE_TEAM_ID?.trim();
  if (!team) return NextResponse.json({}, { status: 404 });
  const appID = `${team}.${process.env.IOS_BUNDLE_ID?.trim() || IOS_BUNDLE_ID}`;
  return NextResponse.json({ applinks: { details: [{ appIDs: [appID], components: [{ "/": "/api/*", exclude: true }, { "/": "/*" }] }] } });
}
