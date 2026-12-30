import { NextResponse } from "next/server";
import {
  exchangeFacebookCode,
  fetchFacebookPages,
  getFacebookOAuthConfig,
  hashFacebookOAuthState,
} from "@/lib/integrations/facebook-oauth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAppOrigin } from "@/lib/supabase/config";
import { createSupabaseClient } from "@/lib/supabase/server";

const FB_SELECT_COOKIE = "lio_fb_select";

function redirectToProfile(request: Request, status: string) {
  const origin = getAppOrigin()?.origin ?? new URL(request.url).origin;
  const target = new URL("/profile", origin);
  target.searchParams.set("facebook", status);
  return NextResponse.redirect(target, { status: 302 });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get("error")?.trim()) {
    return redirectToProfile(request, "denied");
  }

  const code = url.searchParams.get("code")?.trim();
  const state = url.searchParams.get("state")?.trim();
  if (!code || !state) {
    return redirectToProfile(request, "invalid");
  }

  const client = await createSupabaseClient();
  const config = getFacebookOAuthConfig(request.url);
  const admin = createSupabaseAdminClient();
  if (!client || !config || !admin) {
    return redirectToProfile(request, "unconfigured");
  }

  const { data: userData } = await client.auth.getUser();
  if (!userData.user) {
    return redirectToProfile(request, "expired");
  }

  const nowIso = new Date().toISOString();
  const stateHash = hashFacebookOAuthState(state);

  const { data: consumedState, error: stateError } = await admin
    .from("oauth_states")
    .update({ consumed_at: nowIso })
    .eq("state_hash", stateHash)
    .eq("user_id", userData.user.id)
    .eq("provider", "facebook")
    .is("consumed_at", null)
    .gt("expires_at", nowIso)
    .select("state_hash")
    .maybeSingle();

  if (stateError || !consumedState) {
    return redirectToProfile(request, "expired");
  }

  const exchanged = await exchangeFacebookCode(config, code);
  if (!exchanged.ok) {
    return redirectToProfile(request, "failed");
  }

  const pages = await fetchFacebookPages(exchanged.accessToken);
  if (pages.length === 0) {
    return redirectToProfile(request, "no-page");
  }

  // If the user granted access to multiple Pages, let them pick which one to connect.
  if (pages.length > 1) {
    const origin = getAppOrigin()?.origin ?? new URL(request.url).origin;
    const pickerUrl = new URL("/profile/facebook-pages", origin);
    const res = NextResponse.redirect(pickerUrl, { status: 302 });
    res.cookies.set(FB_SELECT_COOKIE, exchanged.accessToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: origin.startsWith("https://"),
      path: "/profile/facebook-pages",
      maxAge: 300,
    });
    return res;
  }

  const page = pages[0];

  const { data: existingOwner } = await admin
    .from("social_connections")
    .select("user_id")
    .eq("provider", "facebook")
    .eq("provider_user_id", page.pageId)
    .maybeSingle();

  if (existingOwner && existingOwner.user_id !== userData.user.id) {
    return redirectToProfile(request, "duplicate");
  }

  const { error: upsertError } = await admin.from("social_connections").upsert(
    {
      user_id: userData.user.id,
      provider: "facebook",
      provider_user_id: page.pageId,
      provider_username: page.username,
      account_type: page.category ?? "PAGE",
      updated_at: nowIso,
    },
    { onConflict: "user_id,provider" },
  );

  if (upsertError) {
    if (upsertError.code === "23505") {
      return redirectToProfile(request, "duplicate");
    }
    return redirectToProfile(request, "failed");
  }

  await admin.from("social_connection_tokens").upsert(
    {
      user_id: userData.user.id,
      provider: "facebook",
      access_token: page.pageAccessToken ?? exchanged.accessToken,
      updated_at: nowIso,
    },
    { onConflict: "user_id,provider" },
  );

  return redirectToProfile(request, "connected");
}
