import { NextResponse } from "next/server";
import {
  buildYouTubeAuthorizeUrl,
  generateYouTubeOAuthState,
  getYouTubeOAuthConfig,
  hashYouTubeOAuthState,
  YOUTUBE_STATE_TTL_MS,
} from "@/lib/integrations/youtube-oauth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAppOrigin } from "@/lib/supabase/config";
import { createSupabaseClient } from "@/lib/supabase/server";

function redirectProfile(request: Request, status: string) {
  const origin = getAppOrigin()?.origin ?? new URL(request.url).origin;
  const url = new URL("/profile", origin);
  url.searchParams.set("youtube", status);
  return NextResponse.redirect(url, { status: 302 });
}

export async function GET(request: Request) {
  const client = await createSupabaseClient();
  const origin = getAppOrigin()?.origin ?? new URL(request.url).origin;
  if (!client) return redirectProfile(request, "unconfigured");

  const { data: userData } = await client.auth.getUser();
  if (!userData.user) {
    return NextResponse.redirect(new URL("/sign-in", origin), { status: 302 });
  }

  const config = getYouTubeOAuthConfig(request.url);
  const admin = createSupabaseAdminClient();
  if (!config || !admin) return redirectProfile(request, "unconfigured");

  const state = generateYouTubeOAuthState();
  const expiresAt = new Date(Date.now() + YOUTUBE_STATE_TTL_MS).toISOString();
  const { error } = await admin.from("oauth_states").insert({
    state_hash: hashYouTubeOAuthState(state),
    user_id: userData.user.id,
    provider: "youtube",
    expires_at: expiresAt,
  });
  if (error) return redirectProfile(request, "failed");

  return NextResponse.redirect(buildYouTubeAuthorizeUrl(config, state), { status: 302 });
}
