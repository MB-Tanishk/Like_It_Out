import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { StatusMessage } from "@/app/fields";
import { ui } from "@/app/ui";
import { CoinIcon } from "@/app/coin-icon";
import { Icon } from "@/app/ui-icon";
import { languages, niches, readChoice } from "@/lib/campaigns/listings";
import { readBalance } from "@/lib/credits/wallet";
import {
  fetchInstagramMedia,
  fetchInstagramMediaUrl,
  publishInstagramLike,
} from "@/lib/integrations/instagram-oauth";
import { requireMember } from "@/lib/identity/require-member";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ReelsFeed, type ReelItem } from "./reels-feed";

export const dynamic = "force-dynamic";
export const metadata = { title: "Videos" };

function extractReelInfo(canonicalUrl: string): { code: string; embedUrl: string } | null {
  try {
    const parsed = new URL(canonicalUrl);
    if (!/(^|\.)instagram\.com$/i.test(parsed.hostname)) return null;
    const match = /^\/(reel|reels)\/([A-Za-z0-9_-]+)/i.exec(parsed.pathname);
    if (!match) return null;
    const code = match[2];
    return {
      code,
      embedUrl: `https://www.instagram.com/reel/${encodeURIComponent(code)}/embed/`,
    };
  } catch {
    return null;
  }
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function engageReel(form: FormData) {
  "use server";
  const { client, memberId } = await requireMember();
  const campaignId = String(form.get("campaign_id") ?? "").trim();
  const actionKind = String(form.get("action_kind") ?? "").trim();
  const feedbackText = String(form.get("feedback_text") ?? "").trim();
  const mediaId = String(form.get("provider_media_id") ?? "").trim();

  if (
    !campaignId ||
    (actionKind !== "eligible_like" && actionKind !== "eligible_share" && actionKind !== "in_app_feedback")
  ) {
    redirect("/videos?status=failed");
  }

  // Real user-triggered Instagram API Like (instant +2 coins ONLY after Meta confirms success).
  if (actionKind === "eligible_like" && mediaId && /^[0-9]{1,40}$/.test(mediaId)) {
    const admin = createSupabaseAdminClient();
    if (!admin) redirect("/videos?status=ig-unconfigured");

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

    if (!igConn?.provider_user_id) {
      redirect("/videos?status=connect-required");
    }
    if (!igToken?.access_token) {
      redirect("/videos?status=ig-reconnect");
    }

    const likeResult = await publishInstagramLike(igToken.access_token, igConn.provider_user_id, mediaId);
    if (!likeResult.ok) {
      if (likeResult.tokenExpired) redirect("/videos?status=ig-reconnect");
      if (likeResult.missingPermission) redirect("/videos?status=ig-permission");
      redirect("/videos?status=ig-like-failed");
    }

    const { error: settleError } = await admin.rpc("settle_verified_like", {
      p_campaign_id: campaignId,
      p_participant_id: memberId,
    });
    if (settleError) {
      if (settleError.code === "PT409") redirect("/videos?status=owner-insufficient");
      if (settleError.code === "23514") redirect("/videos?status=self-blocked");
      redirect("/videos?status=failed");
    }
    revalidatePath("/videos");
    return;
  }

  const { error } = await client.rpc("record_campaign_engagement", {
    p_campaign_id: campaignId,
    p_action_kind: actionKind,
    p_feedback_text: actionKind === "in_app_feedback" ? feedbackText : undefined,
  });

  if (error) {
    if (error.code === "PT403") redirect("/videos?status=connect-required");
    if (error.code === "PT429") redirect("/videos?status=cooldown");
    if (error.code === "PT409") redirect("/videos?status=owner-insufficient");
    if (error.code === "22023") redirect("/videos?status=feedback-short");
    if (error.code === "23514") redirect("/videos?status=self-blocked");
    redirect("/videos?status=failed");
  }

  revalidatePath("/videos");
}

export default async function VideosPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { client, memberId } = await requireMember();
  const { status } = await searchParams;

  await client.rpc("settle_due_engagements");

  const [campaignsRes, oauthRes, balance] = await Promise.all([
    client
      .from("campaigns")
      .select("id, owner_id, title, canonical_url, niche, language, preview_url, provider_media_id, created_at")
      .eq("state", "active")
      .eq("platform", "instagram")
      .order("created_at", { ascending: false })
      .limit(50),
    client
      .from("social_connections")
      .select("provider, provider_user_id, provider_username")
      .eq("user_id", memberId)
      .eq("provider", "instagram")
      .maybeSingle(),
    readBalance(client, memberId),
  ]);

  const rawCampaigns = campaignsRes.data ?? [];
  const listedReels = rawCampaigns
    .map((row) => {
      const info = extractReelInfo(row.canonical_url);
      if (!info) return null;
      return { row, ...info };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const campaignIds = listedReels.map((e) => e.row.id);
  const ownerIds = [...new Set(listedReels.map((e) => e.row.owner_id))];

  const [profilesRes, engagementsRes] = await Promise.all([
    ownerIds.length
      ? client.from("creator_profiles").select("user_id, display_name").in("user_id", ownerIds)
      : Promise.resolve({ data: null }),
    campaignIds.length
      ? client
          .from("campaign_engagements")
          .select("campaign_id, participant_id, action_kind, status")
          .in("campaign_id", campaignIds)
      : Promise.resolve({ data: null }),
  ]);

  const names = new Map(profilesRes.data?.map((p) => [p.user_id, p.display_name]) ?? []);
  const stats = new Map<
    string,
    {
      likes: number;
      shares: number;
      comments: number;
      myLikeStatus: string | null;
      myShareStatus: string | null;
      myCommentStatus: string | null;
    }
  >();

  for (const row of engagementsRes.data ?? []) {
    if ((row.status === "flagged" || row.status === "cancelled") && row.participant_id !== memberId) {
      continue;
    }
    const entry = stats.get(row.campaign_id) ?? {
      likes: 0,
      shares: 0,
      comments: 0,
      myLikeStatus: null,
      myShareStatus: null,
      myCommentStatus: null,
    };
    if (row.action_kind === "eligible_like") {
      if (row.status !== "flagged" && row.status !== "cancelled") entry.likes += 1;
      if (row.participant_id === memberId) entry.myLikeStatus = row.status;
    } else if (row.action_kind === "eligible_share") {
      if (row.status !== "flagged" && row.status !== "cancelled") entry.shares += 1;
      if (row.participant_id === memberId) entry.myShareStatus = row.status;
    } else if (row.action_kind === "in_app_feedback") {
      if (row.status !== "flagged" && row.status !== "cancelled") entry.comments += 1;
      if (row.participant_id === memberId) entry.myCommentStatus = row.status;
    }
    stats.set(row.campaign_id, entry);
  }

  // Resolve fresh signed MP4 video URLs server-side using each Reel owner's Instagram token.
  // Supports both direct provider_media_id lookup and shortcode fallback via owner's /media feed.
  const ownerTokens = new Map<string, string>();
  const ownerIgIds = new Map<string, string>();
  const admin = createSupabaseAdminClient();
  if (admin && ownerIds.length > 0) {
    const [{ data: tokenRows }, { data: connRows }] = await Promise.all([
      admin
        .from("social_connection_tokens")
        .select("user_id, access_token")
        .in("user_id", ownerIds)
        .eq("provider", "instagram"),
      admin
        .from("social_connections")
        .select("user_id, provider_user_id")
        .in("user_id", ownerIds)
        .eq("provider", "instagram"),
    ]);
    for (const t of tokenRows ?? []) {
      if (t.access_token) ownerTokens.set(t.user_id, t.access_token);
    }
    for (const c of connRows ?? []) {
      if (c.provider_user_id) ownerIgIds.set(c.user_id, c.provider_user_id);
    }
  }

  // Build shortcode -> mediaUrl fallback map for owners whose Reels lack provider_media_id.
  const ownerMediaByCode = new Map<string, Map<string, { mediaUrl: string | null; thumbnailUrl: string | null }>>();
  const ownersNeedingFeed = new Set(
    listedReels
      .filter(({ row }) => !row.provider_media_id && ownerTokens.has(row.owner_id) && ownerIgIds.has(row.owner_id))
      .map(({ row }) => row.owner_id),
  );
  await Promise.all(
    [...ownersNeedingFeed].map(async (ownerId) => {
      const token = ownerTokens.get(ownerId)!;
      const igId = ownerIgIds.get(ownerId)!;
      const res = await fetchInstagramMedia(token, igId, 50);
      const codeMap = new Map<string, { mediaUrl: string | null; thumbnailUrl: string | null }>();
      for (const item of res.items) {
        if (item.mediaType !== "VIDEO") continue;
        const info = extractReelInfo(item.permalink);
        if (!info) continue;
        codeMap.set(info.code, {
          mediaUrl: item.videoUrl ?? null,
          thumbnailUrl: item.imageUrl,
        });
      }
      ownerMediaByCode.set(ownerId, codeMap);
    }),
  );

  const videoUrlMap = new Map<string, { mediaUrl: string | null; thumbnailUrl: string | null }>();
  await Promise.all(
    listedReels.map(async ({ row, code }) => {
      const mediaId = row.provider_media_id;
      const token = ownerTokens.get(row.owner_id);
      if (mediaId && token && /^[0-9]{1,40}$/.test(mediaId)) {
        const resolved = await fetchInstagramMediaUrl(token, mediaId);
        if (resolved.mediaUrl) {
          videoUrlMap.set(row.id, resolved);
          return;
        }
      }
      const fallback = ownerMediaByCode.get(row.owner_id)?.get(code);
      if (fallback) {
        videoUrlMap.set(row.id, fallback);
      }
    }),
  );

  const campaignReelItems: ReelItem[] = listedReels.map(({ row, embedUrl }) => {
    const s = stats.get(row.id) ?? {
      likes: 0,
      shares: 0,
      comments: 0,
      myLikeStatus: null,
      myShareStatus: null,
      myCommentStatus: null,
    };
    const resolvedMedia = videoUrlMap.get(row.id);
    return {
      id: row.id,
      title: row.title,
      canonicalUrl: row.canonical_url,
      embedUrl,
      videoUrl: resolvedMedia?.mediaUrl ?? null,
      previewUrl: resolvedMedia?.thumbnailUrl ?? row.preview_url,
      providerMediaId: row.provider_media_id,
      creatorName: names.get(row.owner_id) ?? null,
      nicheLabel: niches[readChoice(niches, row.niche) ?? "other"],
      languageLabel: languages[readChoice(languages, row.language) ?? "other"],
      likes: s.likes,
      shares: s.shares,
      comments: s.comments,
      myLikeStatus: s.myLikeStatus,
      myShareStatus: s.myShareStatus,
      myCommentStatus: s.myCommentStatus,
    };
  });

  const hasOAuth = Boolean(oauthRes.data);
  const reels = shuffle(campaignReelItems);

  return (
    <section>
      <div className={`${ui.pageHeading} mb-3 pb-3`}>
        <div>
          <h1 className={ui.pageTitle}>Videos</h1>
          <p className={ui.pageSubtitle}>
            Instagram Reels from creators &mdash; watch, like, comment, or share.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {balance.data && (
            <Link href="/wallet" className={`${ui.pill} no-underline py-1.5 px-3 text-[0.86rem] tabular-nums`}>
              <CoinIcon size={15} />
              {balance.data.available} coins
            </Link>
          )}
          {!hasOAuth && (
            <Link className={ui.btnSecondary} href="/profile">
              Connect Instagram
            </Link>
          )}
          <Link className={ui.btnPrimary} href="/listings#new-listing">
            <Icon name="add" size={18} /> Add a Reel
          </Link>
        </div>
      </div>

      {status && (
        <div className="[&>p]:mb-3 [&>p]:py-2">
          <StatusMessage
            status={status}
            messages={{
              "ig-permission": "Instagram denied the like request: enable instagram_manage_engagement permission and reconnect.",
              "ig-reconnect": "Your Instagram session expired. Reconnect Instagram on your Profile and try again.",
              "ig-unconfigured": "Instagram API liking is not configured on this environment yet.",
              "ig-like-failed": "Instagram could not publish the like right now. Please try again.",
              "feedback-short": "Write at least 10 characters of genuine feedback.",
              "connect-required": "Connect your Instagram account on your Profile first.",
              cooldown: "Your account is on a temporary 48h earning cooldown due to flagged claims.",
              "owner-insufficient": "This Reel listing is temporarily unavailable.",
              "self-blocked": "You cannot earn coins on your own Reel.",
              failed: "Could not record your action. Please try again.",
            }}
          />
        </div>
      )}

      {campaignsRes.error ? (
        <p className="rounded-xl bg-error-wash px-4 py-3 text-sm font-semibold text-error" role="alert">
          Could not load Reels right now. Refresh to try again.
        </p>
      ) : reels.length === 0 ? (
        <div className={`${ui.card} my-4`}>
          <h2 className="mb-1 text-xl">No published Reels yet</h2>
          <p className="mb-4 text-muted">
            Only published Instagram Reels appear here. Publish a Reel from Listings to show it in Videos.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Link className={ui.btnPrimary} href="/listings?tab=instagram&type=reels">
              <Icon name="add" size={17} /> Publish a Reel
            </Link>
          </div>
        </div>
      ) : (
        <ReelsFeed reels={reels} hasOAuth={hasOAuth} onEngage={engageReel} />
      )}
    </section>
  );
}
