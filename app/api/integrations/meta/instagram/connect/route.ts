import { NextResponse } from "next/server";
import {
  buildInstagramAuthorizeUrl,
  generateOAuthState,
  getInstagramOAuthConfig,
  hashOAuthState,
  INSTAGRAM_STATE_TTL_MS,
} from "@/lib/integrations/instagram-oauth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAppOrigin } from "@/lib/supabase/config";
import { createSupabaseClient } from "@/lib/supabase/server";

function redirectProfile(request: Request, status: string) {
  const origin = getAppOrigin()?.origin ?? new URL(request.url).origin;
  const url = new URL("/profile", origin);
  url.searchParams.set("instagram", status);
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

  const config = getInstagramOAuthConfig(request.url);
  const admin = createSupabaseAdminClient();
  if (!config || !admin) return redirectProfile(request, "unconfigured");

  const state = generateOAuthState();
  const expiresAt = new Date(Date.now() + INSTAGRAM_STATE_TTL_MS).toISOString();
  const { error } = await admin.from("oauth_states").insert({
    state_hash: hashOAuthState(state),
    user_id: userData.user.id,
    provider: "instagram",
    expires_at: expiresAt,
  });
  if (error) return redirectProfile(request, "failed");

  return NextResponse.redirect(buildInstagramAuthorizeUrl(config, state), { status: 302 });
}
