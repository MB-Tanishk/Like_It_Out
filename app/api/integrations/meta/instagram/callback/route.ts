import { NextResponse } from "next/server";
import {
  exchangeInstagramCode,
  fetchInstagramProfile,
  getInstagramOAuthConfig,
  hashOAuthState,
} from "@/lib/integrations/instagram-oauth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAppOrigin } from "@/lib/supabase/config";
import { createSupabaseClient } from "@/lib/supabase/server";

function redirectToProfile(request: Request, status: string) {
  const origin = getAppOrigin()?.origin ?? new URL(request.url).origin;
  const target = new URL("/profile", origin);
  target.searchParams.set("instagram", status);
  return NextResponse.redirect(target, { status: 302 });
}

/**
 * OAuth callback endpoint for optional Instagram account linking.
 * Verifies single-use state bound to the signed-in member, exchanges the code
 * server-side, and stores only provider identity metadata (no raw tokens).
 */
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
  const config = getInstagramOAuthConfig(request.url);
  const admin = createSupabaseAdminClient();
  if (!client || !config || !admin) {
    return redirectToProfile(request, "unconfigured");
  }

  const { data: userData } = await client.auth.getUser();
  if (!userData.user) {
    return redirectToProfile(request, "expired");
  }

  const nowIso = new Date().toISOString();
  const stateHash = hashOAuthState(state);

  // Atomically consume single-use state bound to the signed-in member.
  const { data: consumedState, error: stateError } = await admin
    .from("oauth_states")
    .update({ consumed_at: nowIso })
    .eq("state_hash", stateHash)
    .eq("user_id", userData.user.id)
    .eq("provider", "instagram")
    .is("consumed_at", null)
    .gt("expires_at", nowIso)
    .select("state_hash")
    .maybeSingle();

  if (stateError || !consumedState) {
    return redirectToProfile(request, "expired");
  }

  const exchanged = await exchangeInstagramCode(config, code);
  if (!exchanged.ok) {
    return redirectToProfile(request, "failed");
  }

  const profile = await fetchInstagramProfile(exchanged.accessToken, config);
  if (!profile || !profile.userId) {
    return redirectToProfile(request, "no-instagram-account");
  }

  // Prevent linking the same Instagram account to a different Like It Out member.
  const { data: existingOwner } = await admin
    .from("social_connections")
    .select("user_id")
    .eq("provider", "instagram")
    .eq("provider_user_id", profile.userId)
    .maybeSingle();

  if (existingOwner && existingOwner.user_id !== userData.user.id) {
    return redirectToProfile(request, "duplicate");
  }

  const { error: upsertError } = await admin.from("social_connections").upsert(
    {
      user_id: userData.user.id,
      provider: "instagram",
      provider_user_id: profile.userId,
      provider_username: profile.username,
      account_type: profile.accountType,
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

  // Persist token strictly in the server-only table (cascade-deleted on disconnect/deauth).
  await admin.from("social_connection_tokens").upsert(
    {
      user_id: userData.user.id,
      provider: "instagram",
      access_token: exchanged.accessToken,
      updated_at: nowIso,
    },
    { onConflict: "user_id,provider" },
  );

  return redirectToProfile(request, "connected");
}
