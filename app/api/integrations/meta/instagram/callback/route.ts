import { jsonResponse } from "@/lib/http/member-api";
import { getAppOrigin } from "@/lib/supabase/config";
import { NextResponse } from "next/server";

function redirectToProfile(request: Request, status: string) {
  const origin = getAppOrigin()?.origin ?? new URL(request.url).origin;
  const target = new URL("/profile", origin);
  target.searchParams.set("instagram", status);
  return NextResponse.redirect(target, { status: 302 });
}

/**
 * OAuth callback endpoint for optional Instagram account linking.
 * Fails closed until Phase 4 single-use state storage, token exchange,
 * and provider account linking are enabled.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const error = url.searchParams.get("error")?.trim();
  if (error) {
    return redirectToProfile(request, "denied");
  }

  const code = url.searchParams.get("code")?.trim();
  const state = url.searchParams.get("state")?.trim();
  if (!code || !state) {
    return jsonResponse({ error: "missing_oauth_parameters" }, 400);
  }

  const hasConfig =
    Boolean(process.env.META_APP_ID?.trim() || process.env.INSTAGRAM_APP_ID?.trim()) &&
    Boolean(process.env.META_APP_SECRET?.trim() || process.env.INSTAGRAM_APP_SECRET?.trim());
  if (!hasConfig) {
    return jsonResponse({ error: "instagram_oauth_unconfigured" }, 503);
  }

  // Phase 4 state verification, server-side code exchange, and account linking attach here.
  // Never echo OAuth codes or state back in responses or logs.
  return jsonResponse({ error: "instagram_oauth_not_enabled" }, 503);
}
