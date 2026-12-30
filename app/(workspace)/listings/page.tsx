import Link from "next/link";
import { redirect } from "next/navigation";
import { StatusMessage } from "@/app/fields";
import { SubmitButton } from "@/app/submit-button";
import { ui } from "@/app/ui";
import { Icon } from "@/app/ui-icon";
import { PlatformIcon } from "@/app/platform-icon";
import { CoinIcon } from "@/app/coin-icon";
import { AddOrderModal } from "./add-order-modal";
import { ListingsTabView } from "./listings-tab-view";
import { languages, niches, parsePostLink, platforms, readChoice } from "@/lib/campaigns/listings";
import { SERVICES_BY_PLATFORM, type ServicePlatform } from "@/lib/campaigns/services";
import { listingPublishFee } from "@/lib/credits/listing-fee";
import { readBalance } from "@/lib/credits/wallet";
import { fetchFacebookPagePosts, type FacebookPostItem } from "@/lib/integrations/facebook-oauth";
import { fetchInstagramMedia, type InstagramMediaItem } from "@/lib/integrations/instagram-oauth";
import { fetchYouTubeVideos, type YouTubeVideoItem } from "@/lib/integrations/youtube-oauth";
import { requireMember } from "@/lib/identity/require-member";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Listings" };

const stateBadge: Record<string, string> = {
  active: `${ui.pill} bg-mint text-success`,
  draft: `${ui.pill} bg-lavender text-ink`,
  paused: `${ui.pill} border border-line bg-page text-muted`,
};

async function publish(form: FormData) {
  "use server";
  const { client } = await requireMember();
  const link = parsePostLink(String(form.get("url") ?? "").trim());
  const title = String(form.get("title") ?? "").trim();
  const niche = readChoice(niches, form.get("niche"));
  const language = readChoice(languages, form.get("language"));
  if (!link || !title || title.length > 120 || !niche || !language) redirect("/listings?status=invalid");

  const state = form.get("publish") === "draft" ? "draft" : "active";
  const rawPreview = String(form.get("preview_url") ?? "").trim();
  const previewUrl =
    rawPreview && rawPreview.length <= 2048 && rawPreview.startsWith("https://") ? rawPreview : null;
  const rawMediaId = String(form.get("provider_media_id") ?? "").trim();
  const providerMediaId = rawMediaId && /^[0-9]{1,40}$/.test(rawMediaId) ? rawMediaId : null;

  const platformServices =
    link.platform in SERVICES_BY_PLATFORM
      ? SERVICES_BY_PLATFORM[link.platform as ServicePlatform]
      : null;
  const rawServices = String(form.get("selected_services") ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const uniqueServices = Array.from(new Set(rawServices));
  const allowedServiceMap = new Map((platformServices ?? []).map((s) => [s.id, s.coins]));
  if (
    platformServices &&
    uniqueServices.length > 0 &&
    uniqueServices.some((id) => !allowedServiceMap.has(id))
  ) {
    redirect("/listings?status=invalid");
  }
  const requestedServices = platformServices ? uniqueServices : [];

  const rawQty = Number(form.get("order_quantity") ?? 1);
  if (!Number.isFinite(rawQty) || rawQty < 1 || rawQty > 100) {
    redirect("/listings?status=invalid");
  }
  const orderQuantity = Math.round(rawQty);

  const unitTotal = requestedServices.reduce((sum, id) => sum + (allowedServiceMap.get(id) ?? 0), 0);
  const expectedFee = requestedServices.length > 0 ? unitTotal * orderQuantity : listingPublishFee;

  const { error } = await client.from("campaigns").insert({
    ...link,
    title,
    niche,
    language,
    state,
    preview_url: previewUrl,
    provider_media_id: providerMediaId,
    requested_services: requestedServices,
    order_quantity: orderQuantity,
  });
  if (error?.code === "23505") redirect("/listings?status=duplicate");
  if (error?.code === "PT403") redirect("/listings?status=connect-required");
  if (error?.code === "PT409") redirect(`/listings?status=insufficient&required=${expectedFee}`);
  redirect(
    error
      ? "/listings?status=failed"
      : state === "draft"
        ? "/listings?status=draft"
        : `/listings?status=published&charged=${expectedFee}`,
  );
}

async function topUpEscrow(form: FormData) {
  "use server";
  const { client } = await requireMember();
  const id = String(form.get("id") ?? "").trim();
  if (!id) redirect("/listings?status=failed");
  const { error } = await client.rpc("top_up_campaign_escrow", { p_campaign_id: id });
  if (error?.code === "PT409") redirect("/listings?status=insufficient");
  redirect(error ? "/listings?status=failed" : "/listings?status=topped-up");
}

async function reviewClaim(form: FormData) {
  "use server";
  const { client } = await requireMember();
  const id = String(form.get("id") ?? "").trim();
  const decision = String(form.get("decision") ?? "").trim();
  if (!id || (decision !== "approve" && decision !== "flag")) redirect("/listings?status=failed");
  const { error } = await client.rpc("review_campaign_engagement", {
    p_engagement_id: id,
    p_decision: decision,
  });
  if (error) redirect("/listings?status=failed");
  redirect(decision === "approve" ? "/listings?status=claim-approved" : "/listings?status=claim-flagged");
}

async function setState(form: FormData) {
  "use server";
  const { client, memberId } = await requireMember();
  const id = String(form.get("id") ?? "");
  const state = form.get("state");
  if (state !== "active" && state !== "paused" && state !== "removed") redirect("/listings?status=failed");
  const { data, error } = await client
    .from("campaigns")
    .update({ state })
    .eq("id", id)
    .eq("owner_id", memberId)
    .neq("state", "removed")
    .select("id")
    .maybeSingle();
  if (error?.code === "PT409") redirect("/listings?status=insufficient");
  redirect(data && !error ? "/listings?status=updated" : "/listings?status=failed");
}

export default async function ListingsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; tab?: string; type?: string; charged?: string; required?: string }>;
}) {
  const { client, memberId } = await requireMember();
  const { status, tab, type, charged, required } = await searchParams;
  const chargedCoins = Number.isFinite(Number(charged)) && Number(charged) > 0 ? Math.round(Number(charged)) : listingPublishFee;
  const requiredCoins = Number.isFinite(Number(required)) && Number(required) > 0 ? Math.round(Number(required)) : listingPublishFee;
  const activeTab: "listings" | "instagram" | "youtube" | "facebook" =
    tab === "instagram"
      ? "instagram"
      : tab === "youtube"
        ? "youtube"
        : tab === "facebook"
          ? "facebook"
          : "listings";
  const igFilter: "all" | "posts" | "reels" =
    type === "posts" ? "posts" : type === "reels" ? "reels" : "all";
  const ytFilter: "all" | "videos" | "shorts" =
    type === "videos" ? "videos" : type === "shorts" ? "shorts" : "all";
  const [{ data, error }, balance, igConn, ytConn, fbConn, profileRes, oauthCheck] = await Promise.all([
    client
      .from("campaigns")
      .select("id, title, platform, niche, language, canonical_url, state, escrow_balance, preview_url")
      .eq("owner_id", memberId)
      .neq("state", "removed")
      .order("created_at", { ascending: false }),
    readBalance(client, memberId),
    client
      .from("social_connections")
      .select("provider_user_id, provider_username")
      .eq("user_id", memberId)
      .eq("provider", "instagram")
      .maybeSingle(),
    client
      .from("social_connections")
      .select("provider_user_id, provider_username")
      .eq("user_id", memberId)
      .eq("provider", "youtube")
      .maybeSingle(),
    client
      .from("social_connections")
      .select("provider_user_id, provider_username")
      .eq("user_id", memberId)
      .eq("provider", "facebook")
      .maybeSingle(),
    client.from("creator_profiles").select("niche, language").eq("user_id", memberId).maybeSingle(),
    client
      .from("social_connections")
      .select("id")
      .eq("user_id", memberId)
      .in("provider", ["instagram", "facebook", "youtube"])
      .limit(1),
  ]);

  const hasOAuth = Boolean(oauthCheck.data && oauthCheck.data.length > 0);
  const myCampaignIds = (data ?? []).map((c) => c.id);
  const pendingClaimsRes = myCampaignIds.length
    ? await client
        .from("campaign_engagements")
        .select("id, campaign_id, action_kind, created_at, feedback_text, status")
        .in("campaign_id", myCampaignIds)
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(30)
    : { data: [] };
  const campaignTitles = new Map((data ?? []).map((c) => [c.id, c.title]));
  const pendingClaims = pendingClaimsRes.data ?? [];

  const defaultNiche = readChoice(niches, profileRes.data?.niche) ?? "other";
  const defaultLanguage = readChoice(languages, profileRes.data?.language) ?? "en";
  const existingUrls = new Set((data ?? []).map((p) => p.canonical_url));

  let igMedia: InstagramMediaItem[] = [];
  let needsReconnect = false;
  if (igConn.data) {
    const admin = createSupabaseAdminClient();
    const tokenRow = admin
      ? await admin
          .from("social_connection_tokens")
          .select("access_token")
          .eq("user_id", memberId)
          .eq("provider", "instagram")
          .maybeSingle()
      : null;
    if (tokenRow?.data?.access_token) {
      const media = await fetchInstagramMedia(tokenRow.data.access_token, igConn.data.provider_user_id, 24);
      igMedia = media.items;
      needsReconnect = media.tokenExpired;
    } else {
      needsReconnect = true;
    }
  }

  const igPosts = igMedia.filter((item) => item.mediaType !== "VIDEO");
  const igReels = igMedia.filter((item) => item.mediaType === "VIDEO");
  const visibleIgMedia =
    igFilter === "posts" ? igPosts : igFilter === "reels" ? igReels : igMedia;

  let ytVideos: YouTubeVideoItem[] = [];
  let ytNeedsReconnect = false;
  if (ytConn.data) {
    const admin = createSupabaseAdminClient();
    const tokenRow = admin
      ? await admin
          .from("social_connection_tokens")
          .select("access_token")
          .eq("user_id", memberId)
          .eq("provider", "youtube")
          .maybeSingle()
      : null;
    if (tokenRow?.data?.access_token) {
      const ytRes = await fetchYouTubeVideos(tokenRow.data.access_token, ytConn.data.provider_user_id, 24);
      ytVideos = ytRes.items;
      ytNeedsReconnect = ytRes.tokenExpired;
    } else {
      ytNeedsReconnect = true;
    }
  }

  const ytLongVideos = ytVideos.filter((item) => !item.isShort);
  const ytShorts = ytVideos.filter((item) => item.isShort);
  const visibleYtVideos =
    ytFilter === "videos" ? ytLongVideos : ytFilter === "shorts" ? ytShorts : ytVideos;

  let fbPosts: FacebookPostItem[] = [];
  let fbNeedsReconnect = false;
  let fbMissingPermission = false;
  if (fbConn.data) {
    const admin = createSupabaseAdminClient();
    const tokenRow = admin
      ? await admin
          .from("social_connection_tokens")
          .select("access_token")
          .eq("user_id", memberId)
          .eq("provider", "facebook")
          .maybeSingle()
      : null;
    if (tokenRow?.data?.access_token) {
      const fbRes = await fetchFacebookPagePosts(tokenRow.data.access_token, fbConn.data.provider_user_id, 24);
      fbPosts = fbRes.items;
      fbNeedsReconnect = fbRes.tokenExpired;
      fbMissingPermission = fbRes.missingPermission;
    } else {
      fbNeedsReconnect = true;
    }
  }

  return (
    <section>
      <div className={ui.pageHeading}>
        <div>
          <h1 className={ui.pageTitle}>My listings</h1>
          <p className={ui.pageSubtitle}>
            Manage your active posts and publish directly from your connected Instagram account.
          </p>
        </div>
        {balance.data && (
          <Link href="/wallet" className={`${ui.pill} py-1.5 px-3 text-[0.86rem] tabular-nums no-underline`}>
            <CoinIcon size={15} />
            {balance.data.available} coins
          </Link>
        )}
      </div>

      <StatusMessage
        status={status}
        messages={{
          invalid: "Enter a supported public post URL and check the other fields.",
          duplicate: "This post URL is already listed on Like It Out.",
          "connect-required": "Connect an Instagram, Facebook, or YouTube account on your Profile before publishing.",
          failed: "Could not save the change. Try again.",
          insufficient: `Publishing requires ${requiredCoins} available coins.`,
          draft: "Draft saved. You can publish it from your listings.",
          published: `Order published! ${chargedCoins} coins charged.`,
          "claim-approved": "Claim approved! +2 coins released to the participant.",
          "claim-flagged": "Claim flagged as fake and strike recorded.",
          updated: "Listing updated.",
        }}
      />

      {!hasOAuth && (
        <div className={`${ui.card} mb-5 flex flex-wrap items-center justify-between gap-3 border-accent/30 bg-sky/40`}>
          <div>
            <p className="m-0 text-sm font-bold text-ink">Connect an account before publishing</p>
            <p className="m-0 mt-0.5 text-[0.86rem] text-muted">
              Link Instagram (live), Facebook, or YouTube on your Profile to publish posts to discovery.
            </p>
          </div>
          <Link className={ui.btnPrimary} href="/profile">
            Connect account
          </Link>
        </div>
      )}

      {pendingClaims.length > 0 && (
        <div className={`${ui.card} mb-6 grid gap-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={ui.sectionTitle}>Pending claims to review</h2>
            <span className={`${ui.pill} tabular-nums`}>{pendingClaims.length} pending</span>
          </div>
          <p className="m-0 text-[0.86rem] text-muted">
            Confirm genuine likes/shares to release +2 coins immediately, or flag fake claims (3 flags = 48h cooldown).
          </p>
          <ul className="m-0 grid list-none gap-2.5 p-0">
            {pendingClaims.map((claim) => (
              <li
                key={claim.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-sky/30 px-4 py-3"
              >
                <div>
                  <p className="m-0 text-sm font-bold text-ink">
                    {claim.action_kind === "eligible_share" ? "Share claim" : "Like claim"} ·{" "}
                    {campaignTitles.get(claim.campaign_id) ?? "Your post"}
                  </p>
                  <p className="m-0 mt-0.5 text-xs text-muted">Auto-settles after 24h if uncontested</p>
                </div>
                <div className="flex items-center gap-2">
                  <form action={reviewClaim}>
                    <input type="hidden" name="id" value={claim.id} />
                    <input type="hidden" name="decision" value="approve" />
                    <SubmitButton busy="Approving…">Approve (+2)</SubmitButton>
                  </form>
                  <form action={reviewClaim}>
                    <input type="hidden" name="id" value={claim.id} />
                    <input type="hidden" name="decision" value="flag" />
                    <SubmitButton variant="danger" busy="Flagging…">Flag fake</SubmitButton>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Tab Bar + Content with Instant Shimmer Skeleton */}
      <ListingsTabView
        activeTab={activeTab}
        listingsCount={!error && data ? data.length : null}
        instagramCount={igConn.data && !needsReconnect ? igMedia.length : null}
        youtubeCount={ytConn.data && !ytNeedsReconnect ? ytVideos.length : null}
        facebookCount={fbConn.data && !fbNeedsReconnect && !fbMissingPermission ? fbPosts.length : null}
        refreshHref={
          activeTab === "instagram" && igConn.data && !needsReconnect
            ? "/listings?tab=instagram"
            : activeTab === "youtube" && ytConn.data && !ytNeedsReconnect
              ? "/listings?tab=youtube"
              : activeTab === "facebook" && fbConn.data && !fbNeedsReconnect
                ? "/listings?tab=facebook"
                : null
        }
        refreshLabel={
          activeTab === "instagram"
            ? "Refresh posts"
            : activeTab === "youtube"
              ? "Refresh videos"
              : activeTab === "facebook"
                ? "Refresh posts"
                : null
        }
      >

      {activeTab === "listings" ? (
      <div id="new-listing">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className={ui.sectionTitle}>Published &amp; draft listings</h2>
          {!error && data && <span className="text-xs font-medium text-muted tabular-nums">{data.length} total</span>}
        </div>

          {error ? (
            <p className="mb-4 rounded-xl bg-error-wash px-4 py-3 text-[0.92rem] font-semibold text-error" role="alert">
              Could not load your listings. Refresh to try again.
            </p>
          ) : data.length === 0 ? (
            <div className={ui.card}>
              <p className="m-0 text-muted">Your drafts and published posts will appear here.</p>
            </div>
          ) : (
            <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {data.map((post) => {
                const platformLabel = platforms[readChoice(platforms, post.platform) ?? "youtube"];
                return (
                  <li key={post.id} className="flex flex-col overflow-hidden rounded-xl border border-line bg-paper shadow-xs transition-colors hover:border-field-line">
                    <a
                      href={post.canonical_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block border-b border-line bg-sky"
                    >
                      {post.preview_url ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={post.preview_url}
                          alt={post.title}
                          className="aspect-[4/3] w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 text-xs font-medium text-muted">
                          <PlatformIcon platform={post.platform} size={24} />
                          <span>{platformLabel}</span>
                        </div>
                      )}
                    </a>
                    <div className="flex flex-1 flex-col gap-2.5 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className={stateBadge[post.state] ?? ui.pill}>{post.state}</span>
                        <span className={`${ui.pill} bg-mint text-success`}>Unlimited</span>
                      </div>
                      <h3 className="m-0 line-clamp-2 text-[0.92rem] leading-snug font-semibold text-ink">
                        {post.title}
                      </h3>
                      <p className="m-0 flex items-center gap-1.5 text-xs font-medium text-muted">
                        <PlatformIcon platform={post.platform} size={13} />
                        <span>
                          {platformLabel} · {niches[readChoice(niches, post.niche) ?? "other"]} ·{" "}
                          {languages[readChoice(languages, post.language) ?? "other"]}
                        </span>
                      </p>
                      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-3">
                        <form action={setState}>
                          <input type="hidden" name="id" value={post.id} />
                          <SubmitButton
                            variant="secondary"
                            className="min-h-[36px] px-3.5 text-[0.78rem]"
                            name="state"
                            value={post.state === "active" ? "paused" : "active"}
                          >
                            {post.state === "active" ? "Pause" : post.state === "draft" ? `Publish (${listingPublishFee})` : "Resume"}
                          </SubmitButton>
                        </form>
                        <a
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-full px-2.5 text-[0.78rem] font-bold text-carbon no-underline hover:bg-sky"
                          href={post.canonical_url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open <Icon name="external" size={13} />
                        </a>
                        <details className="ml-auto open:mt-1 open:basis-full open:rounded-[14px] open:border open:border-error/40 open:bg-error-wash open:p-2.5">
                          <summary className="inline-flex min-h-[36px] cursor-pointer list-none items-center rounded-full px-2.5 text-[0.78rem] font-bold text-error hover:bg-error-wash [&::-webkit-details-marker]:hidden">
                            Remove
                          </summary>
                          <form className="mt-2 grid gap-2" action={setState}>
                            <input type="hidden" name="id" value={post.id} />
                            <p className="m-0 text-[0.76rem] font-medium text-muted">Permanent removal — cannot be undone.</p>
                            <SubmitButton
                              variant="danger"
                              className="min-h-[34px] px-3 text-[0.76rem]"
                              name="state"
                              value="removed"
                              busy="Removing…"
                            >
                              Confirm removal
                            </SubmitButton>
                          </form>
                        </details>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
      </div>
      ) : activeTab === "facebook" ? (
        !fbConn.data ? (
          <div className={`${ui.card} flex flex-wrap items-center justify-between gap-4`}>
            <div className="flex items-center gap-3">
              <PlatformIcon platform="facebook" size={26} />
              <div>
                <h2 className="m-0 text-sm font-semibold text-ink">No Facebook Page connected</h2>
                <p className="m-0 mt-0.5 text-xs text-muted">
                  Connect your Facebook Page to browse and publish posts directly.
                </p>
              </div>
            </div>
            <a className={ui.btnPrimary} href="/api/integrations/meta/facebook/connect">
              Connect Facebook
            </a>
          </div>
        ) : (
          <div>
            <div className="mb-3">
              <h2 className={`${ui.sectionTitle} flex items-center gap-2`}>
                <PlatformIcon platform="facebook" size={20} />
                Connected Page{fbConn.data.provider_username ? ` · ${fbConn.data.provider_username}` : ""}
              </h2>
              <p className="m-0 mt-0.5 text-xs text-muted">
                Recent posts from your connected Facebook Page.
              </p>
            </div>

            {fbNeedsReconnect ? (
              <div className={`${ui.card} flex flex-wrap items-center justify-between gap-3`}>
                <p className="m-0 text-[0.92rem] text-muted">
                  Your Facebook session expired. Reconnect Facebook to browse and publish Page posts.
                </p>
                <a className={ui.btnPrimary} href="/api/integrations/meta/facebook/connect">
                  Reconnect Facebook
                </a>
              </div>
            ) : fbMissingPermission ? (
              <div className={`${ui.card} flex flex-wrap items-center justify-between gap-3`}>
                <div>
                  <p className="m-0 text-sm font-semibold text-ink">Page posts permission needed</p>
                  <p className="m-0 mt-1 text-xs text-muted">
                    Reconnect Facebook to grant <code>pages_read_engagement</code> (make sure it is added under Meta App Dashboard → Use cases → Manage everything on your Page).
                  </p>
                </div>
                <a className={ui.btnPrimary} href="/api/integrations/meta/facebook/connect">
                  Reconnect Facebook
                </a>
              </div>
            ) : fbPosts.length === 0 ? (
              <div className={ui.card}>
                <p className="m-0 text-muted">No published posts were returned for this Facebook Page yet.</p>
              </div>
            ) : (
              <ul className="m-0 grid list-none grid-cols-1 gap-5 p-0 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {fbPosts.map((item) => {
                  const parsed = parsePostLink(item.permalink);
                  const alreadyListed = parsed ? existingUrls.has(parsed.canonical_url) : false;
                  return (
                    <li key={item.id} className={`${ui.card} flex flex-col gap-3 p-4`}>
                      {item.imageUrl ? (
                        <a
                          href={item.permalink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block overflow-hidden rounded-xl border border-line bg-sky/30"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="aspect-square w-full object-cover"
                            loading="lazy"
                          />
                        </a>
                      ) : (
                        <div className="flex aspect-square w-full items-center justify-center rounded-xl border border-line bg-sky/30 text-sm font-semibold text-muted">
                          Post
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className={ui.pill}>Post</span>
                        {alreadyListed && <span className={`${ui.pill} bg-mint text-success`}>Listed</span>}
                      </div>
                      <p className="m-0 line-clamp-2 text-[0.9rem] font-semibold text-ink">{item.title}</p>
                      {parsed ? (
                        alreadyListed ? (
                          <a className={ui.btnQuiet} href={parsed.canonical_url} target="_blank" rel="noopener noreferrer">
                            View on Facebook <Icon name="external" size={14} />
                          </a>
                        ) : (
                          <AddOrderModal
                            platform="facebook"
                            title={item.title}
                            url={item.permalink}
                            previewUrl={item.imageUrl}
                            providerMediaId={item.id}
                            mediaLabel="Post"
                            defaultNiche={defaultNiche}
                            defaultLanguage={defaultLanguage}
                            availableCoins={balance.data?.available ?? 0}
                            publishFee={listingPublishFee}
                            action={publish}
                          />
                        )
                      ) : (
                        <p className="m-0 text-xs text-muted">Unsupported link format.</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )
      ) : activeTab === "youtube" ? (
        !ytConn.data ? (
          <div className={`${ui.card} flex flex-wrap items-center justify-between gap-4`}>
            <div className="flex items-center gap-3">
              <PlatformIcon platform="youtube" size={26} />
              <div>
                <h2 className="m-0 text-sm font-semibold text-ink">No YouTube channel connected</h2>
                <p className="m-0 mt-0.5 text-xs text-muted">
                  Connect your YouTube channel to browse and publish videos and Shorts directly.
                </p>
              </div>
            </div>
            <a className={ui.btnPrimary} href="/api/integrations/google/youtube/connect">
              Connect YouTube
            </a>
          </div>
        ) : (
          <div>
            {!ytNeedsReconnect && ytVideos.length > 0 && (
              <nav
                aria-label="YouTube media type"
                className="mb-3 inline-flex items-center gap-1 rounded-full border border-line bg-paper p-1 shadow-xs"
              >
                <Link
                  href="/listings?tab=youtube"
                  aria-current={ytFilter === "all" ? "page" : undefined}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-sm font-bold no-underline transition-colors ${
                    ytFilter === "all" ? "bg-ink text-paper" : "text-muted hover:text-ink"
                  }`}
                >
                  All
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[0.7rem] tabular-nums ${
                      ytFilter === "all" ? "bg-white/20 text-paper" : "bg-mist text-ink/80"
                    }`}
                  >
                    {ytVideos.length}
                  </span>
                </Link>
                <Link
                  href="/listings?tab=youtube&type=videos"
                  aria-current={ytFilter === "videos" ? "page" : undefined}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-sm font-bold no-underline transition-colors ${
                    ytFilter === "videos" ? "bg-ink text-paper" : "text-muted hover:text-ink"
                  }`}
                >
                  Videos
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[0.7rem] tabular-nums ${
                      ytFilter === "videos" ? "bg-white/20 text-paper" : "bg-mist text-ink/80"
                    }`}
                  >
                    {ytLongVideos.length}
                  </span>
                </Link>
                <Link
                  href="/listings?tab=youtube&type=shorts"
                  aria-current={ytFilter === "shorts" ? "page" : undefined}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-sm font-bold no-underline transition-colors ${
                    ytFilter === "shorts" ? "bg-ink text-paper" : "text-muted hover:text-ink"
                  }`}
                >
                  Shorts
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[0.7rem] tabular-nums ${
                      ytFilter === "shorts" ? "bg-white/20 text-paper" : "bg-mist text-ink/80"
                    }`}
                  >
                    {ytShorts.length}
                  </span>
                </Link>
              </nav>
            )}

            <div className="mb-3">
              <h2 className={`${ui.sectionTitle} flex items-center gap-2`}>
                <PlatformIcon platform="youtube" size={20} />
                Connected channel{ytConn.data.provider_username ? ` · @${ytConn.data.provider_username}` : ""}
              </h2>
              <p className="m-0 mt-0.5 text-xs text-muted">
                Latest videos and Shorts load automatically every time you open this tab.
              </p>
            </div>

            {ytNeedsReconnect ? (
              <div className={`${ui.card} flex flex-wrap items-center justify-between gap-3`}>
                <p className="m-0 text-[0.92rem] text-muted">
                  Your YouTube session expired. Reconnect YouTube to browse and publish videos and Shorts.
                </p>
                <a className={ui.btnPrimary} href="/api/integrations/google/youtube/connect">
                  Reconnect YouTube
                </a>
              </div>
            ) : ytVideos.length === 0 ? (
              <div className={ui.card}>
                <p className="m-0 text-muted">No videos or Shorts were returned for this YouTube channel yet.</p>
              </div>
            ) : visibleYtVideos.length === 0 ? (
              <div className={ui.card}>
                <p className="m-0 text-muted">
                  {ytFilter === "videos"
                    ? "No long-form videos found on this channel yet."
                    : "No Shorts (60s or shorter) found on this channel yet."}
                </p>
              </div>
            ) : (
              <ul className="m-0 grid list-none grid-cols-1 gap-5 p-0 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visibleYtVideos.map((item) => {
                  const parsed = parsePostLink(item.permalink);
                  const alreadyListed = parsed ? existingUrls.has(parsed.canonical_url) : false;
                  const mediaLabel = item.isShort ? "Short" : "Video";
                  return (
                    <li key={item.id} className={`${ui.card} flex flex-col gap-3 p-4`}>
                      {item.thumbnailUrl ? (
                        <a
                          href={item.permalink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block overflow-hidden rounded-xl border border-line bg-sky/30"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.thumbnailUrl}
                            alt={item.title}
                            className="aspect-video w-full object-cover"
                            loading="lazy"
                          />
                        </a>
                      ) : (
                        <div className="flex aspect-video w-full items-center justify-center rounded-xl border border-line bg-sky/30 text-sm font-semibold text-muted">
                          {mediaLabel}
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className={ui.pill}>{mediaLabel}</span>
                        {alreadyListed && <span className={`${ui.pill} bg-mint text-success`}>Listed</span>}
                      </div>
                      <p className="m-0 line-clamp-2 text-[0.9rem] font-semibold text-ink">{item.title}</p>
                      {parsed ? (
                        alreadyListed ? (
                          <a className={ui.btnQuiet} href={parsed.canonical_url} target="_blank" rel="noopener noreferrer">
                            View on YouTube <Icon name="external" size={14} />
                          </a>
                        ) : (
                          <AddOrderModal
                            platform="youtube"
                            title={item.title}
                            url={item.permalink}
                            previewUrl={item.thumbnailUrl}
                            providerMediaId={item.id}
                            mediaLabel={mediaLabel}
                            defaultNiche={defaultNiche}
                            defaultLanguage={defaultLanguage}
                            availableCoins={balance.data?.available ?? 0}
                            publishFee={listingPublishFee}
                            action={publish}
                          />
                        )
                      ) : (
                        <p className="m-0 text-xs text-muted">Unsupported link format.</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )
      ) : !igConn.data ? (
        <div className={`${ui.card} flex flex-wrap items-center justify-between gap-4`}>
          <div className="flex items-center gap-3">
            <PlatformIcon platform="instagram" size={26} />
            <div>
              <h2 className="m-0 text-sm font-semibold text-ink">No Instagram account connected</h2>
              <p className="m-0 mt-0.5 text-xs text-muted">
                Connect your Instagram Business or Creator account to browse and publish posts directly.
              </p>
            </div>
          </div>
          <Link className={ui.btnPrimary} href="/profile">
            Connect Instagram
          </Link>
        </div>
      ) : (
        <div>
          {!needsReconnect && igMedia.length > 0 && (
            <nav
              aria-label="Instagram media type"
              className="mb-3 inline-flex items-center gap-1 rounded-full border border-line bg-paper p-1 shadow-xs"
            >
              <Link
                href="/listings?tab=instagram"
                aria-current={igFilter === "all" ? "page" : undefined}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-sm font-bold no-underline transition-colors ${
                  igFilter === "all" ? "bg-ink text-paper" : "text-muted hover:text-ink"
                }`}
              >
                All
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[0.7rem] tabular-nums ${
                    igFilter === "all" ? "bg-white/20 text-paper" : "bg-mist text-ink/80"
                  }`}
                >
                  {igMedia.length}
                </span>
              </Link>
              <Link
                href="/listings?tab=instagram&type=posts"
                aria-current={igFilter === "posts" ? "page" : undefined}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-sm font-bold no-underline transition-colors ${
                  igFilter === "posts" ? "bg-ink text-paper" : "text-muted hover:text-ink"
                }`}
              >
                Posts
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[0.7rem] tabular-nums ${
                    igFilter === "posts" ? "bg-white/20 text-paper" : "bg-mist text-ink/80"
                  }`}
                >
                  {igPosts.length}
                </span>
              </Link>
              <Link
                href="/listings?tab=instagram&type=reels"
                aria-current={igFilter === "reels" ? "page" : undefined}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-sm font-bold no-underline transition-colors ${
                  igFilter === "reels" ? "bg-ink text-paper" : "text-muted hover:text-ink"
                }`}
              >
                Reels
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[0.7rem] tabular-nums ${
                    igFilter === "reels" ? "bg-white/20 text-paper" : "bg-mist text-ink/80"
                  }`}
                >
                  {igReels.length}
                </span>
              </Link>
            </nav>
          )}

          <div className="mb-3">
            <h2 className={`${ui.sectionTitle} flex items-center gap-2`}>
              <PlatformIcon platform="instagram" size={20} />
              Connected feed{igConn.data.provider_username ? ` · @${igConn.data.provider_username}` : ""}
            </h2>
            <p className="m-0 mt-0.5 text-xs text-muted">
              Latest posts load automatically every time you open this tab — no need to reconnect.
            </p>
          </div>

          {needsReconnect ? (
            <div className={`${ui.card} flex flex-wrap items-center justify-between gap-3`}>
              <p className="m-0 text-[0.92rem] text-muted">
                Reconnect Instagram once to enable importing your recent posts and Reels here.
              </p>
              <a className={ui.btnPrimary} href="/api/integrations/meta/instagram/connect">
                Reconnect Instagram
              </a>
            </div>
          ) : igMedia.length === 0 ? (
            <div className={ui.card}>
              <p className="m-0 text-muted">No public Instagram posts or Reels were returned for this account yet.</p>
            </div>
          ) : visibleIgMedia.length === 0 ? (
            <div className={ui.card}>
              <p className="m-0 text-muted">
                {igFilter === "posts"
                  ? "No image or carousel posts found on this Instagram account yet."
                  : "No Reels found on this Instagram account yet."}
              </p>
            </div>
          ) : (
            <ul className="m-0 grid list-none grid-cols-1 gap-5 p-0 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visibleIgMedia.map((item) => {
                const parsed = parsePostLink(item.permalink);
                const alreadyListed = parsed ? existingUrls.has(parsed.canonical_url) : false;
                const mediaLabel =
                  item.mediaType === "VIDEO" ? "Reel / Video" : item.mediaType === "CAROUSEL_ALBUM" ? "Carousel" : "Image";
                return (
                  <li key={item.id} className={`${ui.card} flex flex-col gap-3 p-4`}>
                    {item.imageUrl ? (
                      <a href={item.permalink} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border border-line bg-sky/30">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="aspect-square w-full object-cover"
                          loading="lazy"
                        />
                      </a>
                    ) : (
                      <div className="flex aspect-square w-full items-center justify-center rounded-xl border border-line bg-sky/30 text-sm font-semibold text-muted">
                        {mediaLabel}
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className={ui.pill}>{mediaLabel}</span>
                      {alreadyListed && <span className={`${ui.pill} bg-mint text-success`}>Listed</span>}
                    </div>
                    <p className="m-0 line-clamp-2 text-[0.9rem] font-semibold text-ink">{item.title}</p>
                    {parsed ? (
                      alreadyListed ? (
                        <a className={ui.btnQuiet} href={parsed.canonical_url} target="_blank" rel="noopener noreferrer">
                          View on Instagram <Icon name="external" size={14} />
                        </a>
                      ) : (
                        <AddOrderModal
                          platform="instagram"
                          title={item.title}
                          url={item.permalink}
                          previewUrl={item.imageUrl}
                          providerMediaId={item.id}
                          mediaLabel={mediaLabel}
                          defaultNiche={defaultNiche}
                          defaultLanguage={defaultLanguage}
                          availableCoins={balance.data?.available ?? 0}
                          publishFee={listingPublishFee}
                          action={publish}
                        />
                      )
                    ) : (
                      <p className="m-0 text-xs text-muted">Unsupported link format.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      </ListingsTabView>
    </section>
  );
}
