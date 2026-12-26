import { NextResponse } from "next/server";
import {
  exchangeYouTubeCode,
  fetchYouTubeChannel,
  getYouTubeOAuthConfig,
  hashYouTubeOAuthState,
} from "@/lib/integrations/youtube-oauth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAppOrigin } from "@/lib/supabase/config";
import { createSupabaseClient } from "@/lib/supabase/server";

function redirectToProfile(request: Request, status: string) {
  const origin = getAppOrigin()?.origin ?? new URL(request.url).origin;
  const target = new URL("/profile", origin);
  target.searchParams.set("youtube", status);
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
  const config = getYouTubeOAuthConfig(request.url);
  const admin = createSupabaseAdminClient();
  if (!client || !config || !admin) {
    return redirectToProfile(request, "unconfigured");
  }

  const { data: userData } = await client.auth.getUser();
  if (!userData.user) {
    return redirectToProfile(request, "expired");
  }

  const nowIso = new Date().toISOString();
  const stateHash = hashYouTubeOAuthState(state);

  const { data: consumedState, error: stateError } = await admin
    .from("oauth_states")
    .update({ consumed_at: nowIso })
    .eq("state_hash", stateHash)
    .eq("user_id", userData.user.id)
    .eq("provider", "youtube")
    .is("consumed_at", null)
    .gt("expires_at", nowIso)
    .select("state_hash")
    .maybeSingle();

  if (stateError || !consumedState) {
    return redirectToProfile(request, "expired");
  }

  const exchanged = await exchangeYouTubeCode(config, code);
  if (!exchanged.ok) {
    return redirectToProfile(request, "failed");
  }

  const channel = await fetchYouTubeChannel(exchanged.accessToken);
  if (!channel || !channel.channelId) {
    return redirectToProfile(request, "no-channel");
  }

  const { data: existingOwner } = await admin
    .from("social_connections")
    .select("user_id")
    .eq("provider", "youtube")
    .eq("provider_user_id", channel.channelId)
    .maybeSingle();

  if (existingOwner && existingOwner.user_id !== userData.user.id) {
    return redirectToProfile(request, "duplicate");
  }

  const { error: upsertError } = await admin.from("social_connections").upsert(
    {
      user_id: userData.user.id,
      provider: "youtube",
      provider_user_id: channel.channelId,
      provider_username: channel.username,
      account_type: channel.accountType,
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
      provider: "youtube",
      access_token: exchanged.accessToken,
      updated_at: nowIso,
    },
    { onConflict: "user_id,provider" },
  );

  return redirectToProfile(request, "connected");
}
