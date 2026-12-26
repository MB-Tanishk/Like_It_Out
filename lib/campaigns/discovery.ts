import { languages, niches, platforms, readChoice } from "@/lib/campaigns/listings";
import { fetchYouTubeChannelAvatars } from "@/lib/integrations/youtube-oauth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { createSupabaseClient } from "@/lib/supabase/server";

type Client = NonNullable<Awaited<ReturnType<typeof createSupabaseClient>>>;

export function discoveryFilters(input: { platform?: string; niche?: string; language?: string; before?: string }) {
  const platform = readChoice(platforms, input.platform);
  const niche = readChoice(niches, input.niche);
  const language = readChoice(languages, input.language);
  const match = typeof input.before === "string"
    ? /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00))~([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.exec(input.before)
    : null;
  const cursor = match && Number.isFinite(Date.parse(match[1])) ? { timestamp: match[1], id: match[2] } : null;
  const invalid = !!((input.platform && !platform) || (input.niche && !niche) || (input.language && !language) || (input.before && !cursor));
  return { platform, niche, language, cursor, invalid };
}

function getPreviewFallback(platform: string, canonicalUrl: string): string | null {
  if (platform === "youtube") {
    try {
      const id = new URL(canonicalUrl).searchParams.get("v");
      if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) {
        return `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export async function readDiscovery(client: Client, memberId: string, filters: ReturnType<typeof discoveryFilters>) {
  // Opportunistically auto-settle any uncontested 24h-old pending claims.
  await client.rpc("settle_due_engagements");

  let query = client
    .from("campaigns")
    .select("title, canonical_url, platform, id, owner_id, created_at, niche, language, preview_url, provider_media_id, escrow_balance, requested_services, order_quantity")
    .eq("state", "active")
    .neq("owner_id", memberId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (filters.platform) query = query.eq("platform", filters.platform);
  if (filters.niche) query = query.eq("niche", filters.niche);
  if (filters.language) query = query.eq("language", filters.language);
  if (filters.cursor) {
    const { timestamp, id } = filters.cursor;
    query = query.or(`created_at.lt.${timestamp},and(created_at.eq.${timestamp},id.lt.${id})`);
  }

  let { data, error } = await query.limit(21);
  if (error?.code === "42703") {
    let fallbackQuery = client
      .from("campaigns")
      .select("title, canonical_url, platform, id, owner_id, created_at, niche, language, preview_url, provider_media_id, escrow_balance")
      .eq("state", "active")
      .neq("owner_id", memberId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
    if (filters.platform) fallbackQuery = fallbackQuery.eq("platform", filters.platform);
    if (filters.niche) fallbackQuery = fallbackQuery.eq("niche", filters.niche);
    if (filters.language) fallbackQuery = fallbackQuery.eq("language", filters.language);
    if (filters.cursor) {
      const { timestamp, id } = filters.cursor;
      fallbackQuery = fallbackQuery.or(`created_at.lt.${timestamp},and(created_at.eq.${timestamp},id.lt.${id})`);
    }
    const fallback = await fallbackQuery.limit(21);
    data = fallback.data
      ? fallback.data.map((row) => ({ ...row, requested_services: [] as string[], order_quantity: 1 }))
      : null;
    error = fallback.error;
  }
  if (error || !data) return { error, posts: [], next: null, hasOAuth: false, connectedPlatforms: [] as string[] };
  const page = data.slice(0, 20);
  const campaignIds = page.map((post) => post.id);
  const ownerIds = [...new Set(page.map((post) => post.owner_id))];

  const admin = createSupabaseAdminClient();
  const [profiles, engagements, oauthCheck, adminProfiles, adminConnections] = await Promise.all([
    ownerIds.length
      ? client.from("creator_profiles").select("user_id, display_name").in("user_id", ownerIds)
      : Promise.resolve({ data: null }),
    campaignIds.length
      ? client
          .from("campaign_engagements")
          .select("campaign_id, participant_id, action_kind, status")
          .in("campaign_id", campaignIds)
      : Promise.resolve({ data: null }),
    client
      .from("social_connections")
      .select("provider")
      .eq("user_id", memberId)
      .in("provider", ["instagram", "facebook", "youtube"]),
    admin && ownerIds.length
      ? admin.from("creator_profiles").select("user_id, display_name").in("user_id", ownerIds)
      : Promise.resolve({ data: null }),
    admin && ownerIds.length
      ? admin
          .from("social_connections")
          .select("user_id, provider, provider_username, provider_user_id")
          .in("user_id", ownerIds)
      : Promise.resolve({ data: null }),
  ]);

  const names = new Map<string, string>();
  for (const row of profiles?.data ?? []) {
    const clean = row.display_name?.trim();
    if (clean) names.set(row.user_id, clean);
  }
  for (const row of adminProfiles?.data ?? []) {
    const clean = row.display_name?.trim();
    if (clean && !names.has(row.user_id)) names.set(row.user_id, clean);
  }

  const platformHandles = new Map<string, string>();
  const anyHandles = new Map<string, string>();
  const ytChannelByOwner = new Map<string, string>();
  for (const row of adminConnections?.data ?? []) {
    if (row.provider === "youtube" && row.provider_user_id) {
      ytChannelByOwner.set(row.user_id, row.provider_user_id);
    }
    const handle = row.provider_username?.trim().replace(/^@/, "");
    if (!handle) continue;
    platformHandles.set(`${row.user_id}:${row.provider}`, handle);
    if (!anyHandles.has(row.user_id)) anyHandles.set(row.user_id, handle);
  }

  const ytAvatarsByOwner = new Map<string, string>();
  if (admin && ytChannelByOwner.size > 0) {
    const candidateTokenUsers = [memberId, ...ytChannelByOwner.keys()];
    const tokenRes = await admin
      .from("social_connection_tokens")
      .select("user_id, access_token")
      .eq("provider", "youtube")
      .in("user_id", candidateTokenUsers)
      .limit(3);
    const tokenRow =
      tokenRes.data?.find((t) => t.user_id === memberId && t.access_token) ??
      tokenRes.data?.find((t) => Boolean(t.access_token));
    if (tokenRow?.access_token) {
      const avatarMap = await fetchYouTubeChannelAvatars(tokenRow.access_token, [
        ...ytChannelByOwner.values(),
      ]);
      for (const [ownerId, channelId] of ytChannelByOwner.entries()) {
        const avatar = avatarMap.get(channelId);
        if (avatar) ytAvatarsByOwner.set(ownerId, avatar);
      }
    }
  }

  const missingOwners = ownerIds.filter((id) => !names.has(id) && !anyHandles.has(id));
  if (admin && missingOwners.length > 0) {
    const userLookups = await Promise.all(
      missingOwners.map((id) => admin.auth.admin.getUserById(id).catch(() => null)),
    );
    for (const res of userLookups) {
      const user = res?.data?.user;
      if (!user) continue;
      const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
      const candidate =
        (typeof meta.full_name === "string" && meta.full_name.trim()) ||
        (typeof meta.name === "string" && meta.name.trim()) ||
        (typeof meta.display_name === "string" && meta.display_name.trim()) ||
        "";
      if (candidate) names.set(user.id, candidate);
    }
  }
  const stats = new Map<
    string,
    {
      likes: number;
      shares: number;
      feedbacks: number;
      completedActions: Map<string, number>;
      myLikeStatus: string | null;
      myShareStatus: string | null;
      myFeedbackStatus: string | null;
      mySubscribeStatus: string | null;
    }
  >();

  const serviceToAction: Record<string, string> = {
    like: "eligible_like",
    share: "eligible_share",
    comment: "in_app_feedback",
    subscribe: "eligible_subscribe",
    follow: "eligible_follow",
    view: "eligible_view",
    save: "eligible_save",
    repost: "eligible_repost",
    story: "eligible_story",
  };

  for (const row of engagements?.data ?? []) {
    if (row.status === "flagged" || row.status === "cancelled") {
      if (row.participant_id !== memberId) continue;
    }
    const entry = stats.get(row.campaign_id) ?? {
      likes: 0,
      shares: 0,
      feedbacks: 0,
      completedActions: new Map<string, number>(),
      myLikeStatus: null,
      myShareStatus: null,
      myFeedbackStatus: null,
      mySubscribeStatus: null,
    };
    if (row.status === "approved" || row.status === "auto_settled") {
      entry.completedActions.set(
        row.action_kind,
        (entry.completedActions.get(row.action_kind) ?? 0) + 1,
      );
    }
    if (row.action_kind === "eligible_like") {
      if (row.status !== "flagged" && row.status !== "cancelled") entry.likes += 1;
      if (row.participant_id === memberId) entry.myLikeStatus = row.status;
    } else if (row.action_kind === "eligible_share") {
      if (row.status !== "flagged" && row.status !== "cancelled") entry.shares += 1;
      if (row.participant_id === memberId) entry.myShareStatus = row.status;
    } else if (row.action_kind === "in_app_feedback") {
      if (row.status !== "flagged" && row.status !== "cancelled") entry.feedbacks += 1;
      if (row.participant_id === memberId) entry.myFeedbackStatus = row.status;
    } else if (row.action_kind === "eligible_subscribe") {
      if (row.participant_id === memberId) entry.mySubscribeStatus = row.status;
    }
    stats.set(row.campaign_id, entry);
  }

  const activePage = page.filter((post) => {
    const services = [...new Set((post.requested_services ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean))];
    if (services.length === 0) return true;
    const qty = Math.max(1, post.order_quantity ?? 1);
    const completedActions = stats.get(post.id)?.completedActions;
    if (!completedActions) return true;
    return !services.every((serviceId) => {
      const actionKind = serviceToAction[serviceId];
      return actionKind ? (completedActions.get(actionKind) ?? 0) >= qty : false;
    });
  });

  const last = page.at(-1);
  const connectedPlatforms = [...new Set((oauthCheck.data ?? []).map((row) => row.provider))];
  return {
    error: null,
    hasOAuth: connectedPlatforms.length > 0,
    connectedPlatforms,
    next: last && data.length > page.length ? `${last.created_at}~${last.id}` : null,
    posts: activePage.map(({ owner_id, preview_url, ...post }) => {
      const s = stats.get(post.id) ?? {
        likes: 0,
        shares: 0,
        feedbacks: 0,
        myLikeStatus: null,
        myShareStatus: null,
        myFeedbackStatus: null,
        mySubscribeStatus: null,
      };
      return {
        ...post,
        creator_name:
          names.get(owner_id) ??
          platformHandles.get(`${owner_id}:${post.platform}`) ??
          anyHandles.get(owner_id) ??
          null,
        creator_avatar_url: post.platform === "youtube" ? (ytAvatarsByOwner.get(owner_id) ?? null) : null,
        preview_url: preview_url || getPreviewFallback(post.platform, post.canonical_url),
        likes: s.likes,
        shares: s.shares,
        feedbacks: s.feedbacks,
        my_like_status: s.myLikeStatus,
        my_share_status: s.myShareStatus,
        my_feedback_status: s.myFeedbackStatus,
        my_subscribe_status: s.mySubscribeStatus,
      };
    }),
  };
}
