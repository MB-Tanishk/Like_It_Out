import { NextResponse } from "next/server";
import {
  fetchYouTubeVideoChannelId,
  publishYouTubeComment,
  publishYouTubeLike,
  publishYouTubeSubscribe,
} from "@/lib/integrations/youtube-oauth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseClient } from "@/lib/supabase/server";

function extractYouTubeVideoId(canonicalUrl: string, fallbackId?: string | null): string | null {
  if (fallbackId && /^[A-Za-z0-9_-]{11}$/.test(fallbackId)) return fallbackId;
  try {
    const parsed = new URL(canonicalUrl);
    if (parsed.hostname.includes("youtu.be")) {
      const id = parsed.pathname.replace(/^\//, "").slice(0, 11);
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    const v = parsed.searchParams.get("v");
    if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
    const shorts = /^\/shorts\/([A-Za-z0-9_-]{11})/.exec(parsed.pathname)?.[1];
    return shorts ?? null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const client = await createSupabaseClient();
  const admin = createSupabaseAdminClient();
  if (!client || !admin) {
    return NextResponse.json({ ok: false, error: "YouTube API is not configured." }, { status: 503 });
  }

  const { data: userData } = await client.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) {
    return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }

  let body: {
    campaignId?: string;
    action?: "like" | "comment" | "subscribe";
    commentText?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request body." }, { status: 400 });
  }

  const campaignId = typeof body.campaignId === "string" ? body.campaignId.trim() : "";
  const action = body.action;
  if (!campaignId || (action !== "like" && action !== "comment" && action !== "subscribe")) {
    return NextResponse.json({ ok: false, error: "Invalid campaign or action." }, { status: 400 });
  }

  const [{ data: campaign }, { data: ytToken }] = await Promise.all([
    client
      .from("campaigns")
      .select("id, owner_id, canonical_url, provider_media_id, platform, state")
      .eq("id", campaignId)
      .eq("platform", "youtube")
      .eq("state", "active")
      .maybeSingle(),
    admin
      .from("social_connection_tokens")
      .select("access_token")
      .eq("user_id", userId)
      .eq("provider", "youtube")
      .maybeSingle(),
  ]);

  if (!campaign) {
    return NextResponse.json({ ok: false, error: "YouTube listing not found." }, { status: 404 });
  }
  if (!ytToken?.access_token) {
    return NextResponse.json(
      { ok: false, code: "connect_required", error: "Please connect your YouTube account on your Profile first." },
      { status: 403 },
    );
  }

  const videoId = extractYouTubeVideoId(campaign.canonical_url, campaign.provider_media_id);
  if (!videoId) {
    return NextResponse.json({ ok: false, error: "Could not resolve YouTube video ID." }, { status: 400 });
  }

  if (action === "like") {
    const result = await publishYouTubeLike(ytToken.access_token, videoId);
    if (!result.ok) {
      const msg = result.tokenExpired
        ? "YouTube session expired. Please reconnect YouTube on your Profile."
        : result.missingPermission
          ? "Reconnect YouTube on your Profile to grant like permission."
          : "Could not like this video on YouTube right now.";
      return NextResponse.json({ ok: false, error: msg }, { status: result.tokenExpired ? 401 : 400 });
    }

    const { error: settleErr } = await admin.rpc("settle_verified_like", {
      p_campaign_id: campaign.id,
      p_participant_id: userId,
    });
    if (settleErr) {
      return NextResponse.json({
        ok: true,
        liked: true,
        coinsAwarded: 0,
        note: settleErr.code === "23514" ? "Liked on YouTube (no coins for own video)." : "Liked on YouTube.",
      });
    }
    return NextResponse.json({ ok: true, liked: true, coinsAwarded: 2 });
  }

  if (action === "comment") {
    const commentText = typeof body.commentText === "string" ? body.commentText.trim() : "";
    if (commentText.length < 10) {
      return NextResponse.json(
        { ok: false, error: "Write at least 10 characters for a genuine comment." },
        { status: 400 },
      );
    }
    const result = await publishYouTubeComment(ytToken.access_token, videoId, commentText);
    if (!result.ok) {
      const msg = result.tokenExpired
        ? "YouTube session expired. Please reconnect YouTube on your Profile."
        : result.missingPermission
          ? "Reconnect YouTube on your Profile to grant comment permission."
          : "Could not post comment on YouTube right now.";
      return NextResponse.json({ ok: false, error: msg }, { status: result.tokenExpired ? 401 : 400 });
    }

    const { error: engErr } = await client.rpc("record_campaign_engagement", {
      p_campaign_id: campaign.id,
      p_action_kind: "in_app_feedback",
      p_feedback_text: commentText,
    });
    return NextResponse.json({
      ok: true,
      commented: true,
      coinsAwarded: engErr ? 0 : 2,
    });
  }

  // Subscribe to the video's owning YouTube channel
  const { data: ownerConn } = await admin
    .from("social_connections")
    .select("provider_user_id")
    .eq("user_id", campaign.owner_id)
    .eq("provider", "youtube")
    .maybeSingle();

  const channelId =
    ownerConn?.provider_user_id ||
    (await fetchYouTubeVideoChannelId(ytToken.access_token, videoId));

  if (!channelId) {
    return NextResponse.json({ ok: false, error: "Could not resolve YouTube channel ID." }, { status: 400 });
  }

  const subResult = await publishYouTubeSubscribe(ytToken.access_token, channelId);
  if (!subResult.ok && !subResult.alreadyDone) {
    const msg = subResult.tokenExpired
      ? "YouTube session expired. Please reconnect YouTube on your Profile."
      : subResult.missingPermission
        ? "Reconnect YouTube on your Profile to grant subscribe permission."
        : "Could not subscribe to this channel right now.";
    return NextResponse.json({ ok: false, error: msg }, { status: subResult.tokenExpired ? 401 : 400 });
  }

  return NextResponse.json({
    ok: true,
    subscribed: true,
    alreadySubscribed: Boolean(!subResult.ok && subResult.alreadyDone),
  });
}
