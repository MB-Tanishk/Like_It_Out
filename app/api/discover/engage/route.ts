import { NextResponse } from "next/server";
import { publishInstagramLike } from "@/lib/integrations/instagram-oauth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseClient } from "@/lib/supabase/server";

const STATUS_MESSAGES: Record<string, string> = {
  "liked-verified": "Liked on Instagram! +2 coins added to your wallet instantly.",
  "liked-pending": "Like claim submitted! +2 coins held in 24h pending escrow until owner confirms or auto-settles.",
  "ig-permission": "Instagram denied the like request: enable instagram_manage_engagement permission in your Meta app and reconnect.",
  "ig-reconnect": "Your Instagram session expired. Reconnect Instagram on your Profile and try again.",
  "ig-unconfigured": "Instagram API liking is not configured on this environment yet.",
  "ig-like-failed": "Instagram could not publish the like right now. Please try again.",
  "shared-pending": "Share claim submitted! +2 coins held in 24h pending escrow until owner confirms or auto-settles.",
  "feedback-rewarded": "Feedback posted! +2 coins added to your wallet.",
  "feedback-short": "Write at least 10 characters of genuine feedback.",
  "connect-required": "Connect an Instagram, Facebook, or YouTube account on your Profile first.",
  cooldown: "Your account is on a temporary 48h earning cooldown due to flagged claims.",
  already: "You already claimed the reward for this action.",
  "owner-insufficient": "This listing is temporarily unavailable.",
  "self-blocked": "You cannot earn coins on your own post.",
  failed: "Could not record your action. Please try again.",
};

function fail(code: string, httpStatus = 400) {
  return NextResponse.json(
    { ok: false, code, message: STATUS_MESSAGES[code] ?? STATUS_MESSAGES.failed },
    { status: httpStatus },
  );
}

export async function POST(request: Request) {
  const client = await createSupabaseClient();
  if (!client) return fail("failed", 503);

  const {
    data: { user },
    error: authError,
  } = await client.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ ok: false, code: "unauthenticated", message: "Please sign in first." }, { status: 401 });
  }
  const memberId = user.id;

  let body: {
    campaignId?: unknown;
    actionKind?: unknown;
    feedbackText?: unknown;
    platform?: unknown;
    providerMediaId?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail("failed", 400);
  }

  const campaignId = typeof body.campaignId === "string" ? body.campaignId.trim() : "";
  const actionKind = typeof body.actionKind === "string" ? body.actionKind.trim() : "";
  const feedbackText = typeof body.feedbackText === "string" ? body.feedbackText.trim() : "";
  const platform = typeof body.platform === "string" ? body.platform.trim() : "";
  const mediaId = typeof body.providerMediaId === "string" ? body.providerMediaId.trim() : "";

  if (
    !campaignId ||
    (actionKind !== "eligible_like" && actionKind !== "eligible_share" && actionKind !== "in_app_feedback")
  ) {
    return fail("failed", 400);
  }

  // Real user-triggered Instagram API Like (instant +2 coins ONLY after Meta confirms success).
  if (actionKind === "eligible_like" && platform === "instagram" && mediaId && /^[0-9]{1,40}$/.test(mediaId)) {
    const admin = createSupabaseAdminClient();
    if (!admin) return fail("ig-unconfigured", 503);

    const [{ data: igConn }, { data: igToken }] = await Promise.all([
      admin
        .from("social_connections")
        .select("provider_user_id")
        .eq("user_id", memberId)
        .eq("provider", "instagram")
        .maybeSingle(),
      admin
        .from("social_connection_tokens")
        .select("access_token")
        .eq("user_id", memberId)
        .eq("provider", "instagram")
        .maybeSingle(),
    ]);

    if (!igConn?.provider_user_id) return fail("connect-required", 403);
    if (!igToken?.access_token) return fail("ig-reconnect", 401);

    const likeResult = await publishInstagramLike(igToken.access_token, igConn.provider_user_id, mediaId);
    if (!likeResult.ok) {
      if (likeResult.tokenExpired) return fail("ig-reconnect", 401);
      if (likeResult.missingPermission) return fail("ig-permission", 403);
      return fail("ig-like-failed", 502);
    }

    const { data: settled, error: settleError } = await admin.rpc("settle_verified_like", {
      p_campaign_id: campaignId,
      p_participant_id: memberId,
    });
    if (settleError) {
      if (settleError.code === "PT409") return fail("owner-insufficient", 409);
      if (settleError.code === "23514") return fail("self-blocked", 403);
      return fail("failed", 500);
    }

    const settledStatus = (settled as { status?: string } | null)?.status;
    if (settledStatus === "already_recorded") {
      return NextResponse.json({
        ok: true,
        code: "already",
        actionStatus: "approved",
        earned: 0,
        message: STATUS_MESSAGES.already,
      });
    }
    return NextResponse.json({
      ok: true,
      code: "liked-verified",
      actionStatus: "approved",
      earned: 2,
      message: STATUS_MESSAGES["liked-verified"],
    });
  }

  const { data, error } = await client.rpc("record_campaign_engagement", {
    p_campaign_id: campaignId,
    p_action_kind: actionKind,
    p_feedback_text: actionKind === "in_app_feedback" ? feedbackText : undefined,
  });

  if (error) {
    if (error.code === "PT403") return fail("connect-required", 403);
    if (error.code === "PT429") return fail("cooldown", 429);
    if (error.code === "PT409") return fail("owner-insufficient", 409);
    if (error.code === "22023") return fail("feedback-short", 400);
    if (error.code === "23514") return fail("self-blocked", 403);
    return fail("failed", 500);
  }

  const rpcStatus = (data as { status?: string } | null)?.status;
  if (rpcStatus === "already_recorded") {
    return NextResponse.json({
      ok: true,
      code: "already",
      actionStatus: actionKind === "in_app_feedback" ? "approved" : "pending",
      earned: 0,
      message: STATUS_MESSAGES.already,
    });
  }
  if (rpcStatus === "rewarded") {
    return NextResponse.json({
      ok: true,
      code: "feedback-rewarded",
      actionStatus: "approved",
      earned: 2,
      message: STATUS_MESSAGES["feedback-rewarded"],
    });
  }

  const code = actionKind === "eligible_share" ? "shared-pending" : "liked-pending";
  return NextResponse.json({
    ok: true,
    code,
    actionStatus: "pending",
    earned: 0,
    message: STATUS_MESSAGES[code],
  });
}
