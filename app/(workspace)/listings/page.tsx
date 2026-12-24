import Link from "next/link";
import { redirect } from "next/navigation";
import { ChoiceField, StatusMessage } from "@/app/fields";
import { SubmitButton } from "@/app/submit-button";
import { ui } from "@/app/ui";
import { Icon } from "@/app/ui-icon";
import { languages, niches, parsePostLink, platforms, readChoice } from "@/lib/campaigns/listings";
import { listingPublishFee } from "@/lib/credits/listing-fee";
import { readBalance } from "@/lib/credits/wallet";
import { fetchInstagramMedia, type InstagramMediaItem } from "@/lib/integrations/instagram-oauth";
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
  const { error } = await client
    .from("campaigns")
    .insert({ ...link, title, niche, language, state, preview_url: previewUrl, provider_media_id: providerMediaId });
  if (error?.code === "23505") redirect("/listings?status=duplicate");
  if (error?.code === "PT403") redirect("/listings?status=connect-required");
  if (error?.code === "PT409") redirect("/listings?status=insufficient");
  redirect(error ? "/listings?status=failed" : `/listings?status=${state === "draft" ? "draft" : "published"}`);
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

export default async function ListingsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { client, memberId } = await requireMember();
  const { status } = await searchParams;
  const [{ data, error }, balance, igConn, profileRes, oauthCheck] = await Promise.all([
    client
      .from("campaigns")
      .select("id, title, platform, niche, language, canonical_url, state, escrow_balance")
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
      const media = await fetchInstagramMedia(tokenRow.data.access_token, igConn.data.provider_user_id, 12);
      igMedia = media.items;
      needsReconnect = media.tokenExpired;
    } else {
      needsReconnect = true;
    }
  }

  return (
    <section>
      <div className={ui.pageHeading}>
        <div>
          <h1 className={ui.pageTitle}>My listings</h1>
          <p className={ui.pageSubtitle}>Submit a public post link or manage your drafts and active listings.</p>
        </div>
      </div>

      <StatusMessage
        status={status}
        messages={{
          invalid: "Enter a supported public post URL and check the other fields.",
          duplicate: "This post URL is already listed on Like It Out.",
          "connect-required": "Connect an Instagram, Facebook, or YouTube account on your Profile before publishing.",
          failed: "Could not save the change. Try again.",
          insufficient: `You need ${listingPublishFee} available coins for refundable escrow.`,
          draft: "Draft saved. You can publish it from your listings.",
          published: `Post published! ${listingPublishFee} coins locked in refundable escrow.`,
          "topped-up": `Added ${listingPublishFee} coins to this listing's escrow.`,
          "claim-approved": "Claim approved! +2 coins released to the participant.",
          "claim-flagged": "Claim flagged as fake. 2 coins returned to escrow and strike recorded.",
          updated: "Listing updated. Unused escrow is refunded when paused or removed.",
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

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
        <div className={`${ui.card} scroll-mt-20 lg:sticky lg:top-20`} id="new-listing">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <h2 className={ui.sectionTitle}>Add a post</h2>
            {balance.data && <span className={`${ui.pill} tabular-nums`}>{balance.data.available} coins</span>}
          </div>
          <p className="mb-4 text-[0.9rem] text-muted">
            Publishing locks {listingPublishFee} coins in <strong>refundable escrow</strong> (funds ~12 actions). Unused coins refund on pause/remove.
          </p>
          <form className="grid gap-3.5" action={publish}>
            <label className={ui.fieldLabel}>
              Post title
              <input className={ui.input} name="title" required maxLength={120} placeholder="e.g. Behind the scenes reel" />
            </label>
            <label className={ui.fieldLabel}>
              Public post URL
              <input
                className={ui.input}
                name="url"
                type="url"
                required
                maxLength={2048}
                placeholder="https://"
                aria-describedby="listing-url-help"
              />
            </label>
            <p id="listing-url-help" className="-mt-1.5 mb-0 text-[0.83rem] text-muted">
              Supports Instagram, Facebook, YouTube, Threads, LinkedIn, Snapchat, Pinterest, Reddit, X, Moj, and ShareChat.
            </p>
            <ChoiceField name="niche" label="Niche" choices={niches} />
            <ChoiceField name="language" label="Language" choices={languages} />
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <SubmitButton name="publish" value="active" busy="Publishing…">
                Publish for {listingPublishFee} coins
              </SubmitButton>
              <SubmitButton variant="secondary" name="publish" value="draft">
                Save draft
              </SubmitButton>
            </div>
          </form>
        </div>

        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className={ui.sectionTitle}>Your posts</h2>
            {!error && data && <span className="text-[0.88rem] font-semibold text-muted">{data.length} total</span>}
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
            <ul className="m-0 grid list-none gap-3.5 p-0">
              {data.map((post) => (
                <li key={post.id} className={ui.listCard}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="m-0 text-[1.06rem]">{post.title}</h3>
                    <span className={stateBadge[post.state] ?? ui.pill}>{post.state}</span>
                  </div>
                  <p className="mt-1.5 mb-3.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.85rem] text-muted">
                    <span>{platforms[readChoice(platforms, post.platform) ?? "youtube"]}</span>
                    <span aria-hidden="true" className="text-field-line">·</span>
                    <span>{niches[readChoice(niches, post.niche) ?? "other"]}</span>
                    <span aria-hidden="true" className="text-field-line">·</span>
                    <span>{languages[readChoice(languages, post.language) ?? "other"]}</span>
                    <span aria-hidden="true" className="text-field-line">·</span>
                    <span className="font-bold text-ink tabular-nums">Escrow: {post.escrow_balance} coins</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <form action={topUpEscrow}>
                      <input type="hidden" name="id" value={post.id} />
                      <SubmitButton variant="secondary" busy="Adding…">
                        +{listingPublishFee} escrow
                      </SubmitButton>
                    </form>
                    <form action={setState}>
                      <input type="hidden" name="id" value={post.id} />
                      <SubmitButton variant="secondary" name="state" value={post.state === "active" ? "paused" : "active"}>
                        {post.state === "active" ? "Pause" : post.state === "draft" ? `Publish (${listingPublishFee} coins)` : "Resume"}
                      </SubmitButton>
                    </form>
                    <a className={ui.btnQuiet} href={post.canonical_url} target="_blank" rel="noopener noreferrer">
                      Open <span className="sr-only">{post.title}</span>
                      <Icon name="external" size={15} />
                    </a>
                    <details className="group ml-auto open:mt-1 open:basis-full open:rounded-xl open:border open:border-error/25 open:bg-error-wash open:p-3">
                      <summary className="inline-flex min-h-[40px] cursor-pointer list-none items-center rounded-full px-3 text-[0.86rem] font-bold text-error hover:bg-error-wash [&::-webkit-details-marker]:hidden">
                        Remove
                      </summary>
                      <form className="mt-2 grid gap-2.5" action={setState}>
                        <input type="hidden" name="id" value={post.id} />
                        <p className="m-0 text-[0.84rem] text-muted">Removing this listing is permanent and cannot be undone.</p>
                        <SubmitButton variant="danger" name="state" value="removed" busy="Removing…">
                          Confirm removal
                        </SubmitButton>
                      </form>
                    </details>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {igConn.data && (
        <div className="mt-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className={ui.sectionTitle}>
                Your Instagram posts{igConn.data.provider_username ? ` · @${igConn.data.provider_username}` : ""}
              </h2>
              <p className="m-0 mt-0.5 text-[0.88rem] text-muted">
                Latest posts load automatically every time you open this page — no need to reconnect.
              </p>
            </div>
            {!needsReconnect && (
              <a className={ui.btnSecondary} href="/listings">
                Refresh posts
              </a>
            )}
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
          ) : (
            <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {igMedia.map((item) => {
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
                        <form className="mt-auto flex flex-wrap items-center gap-2 pt-1" action={publish}>
                          <input type="hidden" name="title" value={item.title} />
                          <input type="hidden" name="url" value={item.permalink} />
                          <input type="hidden" name="preview_url" value={item.imageUrl ?? ""} />
                          <input type="hidden" name="provider_media_id" value={item.id} />
                          <input type="hidden" name="niche" value={defaultNiche} />
                          <input type="hidden" name="language" value={defaultLanguage} />
                          <SubmitButton name="publish" value="active" busy="Publishing…">
                            Publish ({listingPublishFee} coins)
                          </SubmitButton>
                          <SubmitButton variant="secondary" name="publish" value="draft">
                            Save draft
                          </SubmitButton>
                        </form>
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
    </section>
  );
}
