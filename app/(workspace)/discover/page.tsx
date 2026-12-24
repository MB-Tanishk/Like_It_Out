import Link from "next/link";
import { redirect } from "next/navigation";
import { StatusMessage } from "@/app/fields";
import { SubmitButton } from "@/app/submit-button";
import { ui } from "@/app/ui";
import { Icon } from "@/app/ui-icon";
import { PlatformIcon } from "@/app/platform-icon";
import { isFeedbackOnlyPlatform, languages, niches, platforms, readChoice } from "@/lib/campaigns/listings";
import { discoveryFilters, readDiscovery } from "@/lib/campaigns/discovery";
import { readBalance } from "@/lib/credits/wallet";
import { publishInstagramLike } from "@/lib/integrations/instagram-oauth";
import { requireMember } from "@/lib/identity/require-member";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Discover" };

function actionLabel(base: string, status: string | null, count: number) {
  if (status === "pending") return `Pending (${count})`;
  if (status === "approved" || status === "auto_settled") return `${base}d (${count})`;
  if (status === "flagged") return `Flagged (${count})`;
  return `${base} +2 (${count})`;
}

async function engage(form: FormData) {
  "use server";
  const { client, memberId } = await requireMember();
  const campaignId = String(form.get("campaign_id") ?? "").trim();
  const actionKind = String(form.get("action_kind") ?? "").trim();
  const feedbackText = String(form.get("feedback_text") ?? "").trim();
  const platform = String(form.get("platform") ?? "").trim();
  const mediaId = String(form.get("provider_media_id") ?? "").trim();

  if (
    !campaignId ||
    (actionKind !== "eligible_like" && actionKind !== "eligible_share" && actionKind !== "in_app_feedback")
  ) {
    redirect("/discover?status=failed");
  }

  // Real user-triggered Instagram API Like (instant +2 coins ONLY after Meta confirms success).
  if (actionKind === "eligible_like" && platform === "instagram" && mediaId && /^[0-9]{1,40}$/.test(mediaId)) {
    const admin = createSupabaseAdminClient();
    if (!admin) redirect("/discover?status=ig-unconfigured");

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
      redirect("/discover?status=connect-required");
    }
    if (!igToken?.access_token) {
      redirect("/discover?status=ig-reconnect");
    }

    const likeResult = await publishInstagramLike(igToken.access_token, igConn.provider_user_id, mediaId);
    if (!likeResult.ok) {
      if (likeResult.tokenExpired) redirect("/discover?status=ig-reconnect");
      if (likeResult.missingPermission) redirect("/discover?status=ig-permission");
      redirect("/discover?status=ig-like-failed");
    }

    const { data: settled, error: settleError } = await admin.rpc("settle_verified_like", {
      p_campaign_id: campaignId,
      p_participant_id: memberId,
    });
    if (settleError) {
      if (settleError.code === "PT409") redirect("/discover?status=owner-insufficient");
      if (settleError.code === "23514") redirect("/discover?status=self-blocked");
      redirect("/discover?status=failed");
    }
    const settledStatus = (settled as { status?: string } | null)?.status;
    redirect(settledStatus === "already_recorded" ? "/discover?status=already" : "/discover?status=liked-verified");
  }

  const { data, error } = await client.rpc("record_campaign_engagement", {
    p_campaign_id: campaignId,
    p_action_kind: actionKind,
    p_feedback_text: actionKind === "in_app_feedback" ? feedbackText : undefined,
  });

  if (error) {
    if (error.code === "PT403") redirect("/discover?status=connect-required");
    if (error.code === "PT429") redirect("/discover?status=cooldown");
    if (error.code === "PT409") redirect("/discover?status=owner-insufficient");
    if (error.code === "22023") redirect("/discover?status=feedback-short");
    if (error.code === "23514") redirect("/discover?status=self-blocked");
    redirect("/discover?status=failed");
  }

  const status = (data as { status?: string } | null)?.status;
  if (status === "already_recorded") redirect("/discover?status=already");
  if (status === "rewarded") redirect("/discover?status=feedback-rewarded");
  redirect(actionKind === "eligible_share" ? "/discover?status=shared-pending" : "/discover?status=liked-pending");
}

export default async function DiscoveryPage({
  searchParams,
}: {
  searchParams: Promise<{
    platform?: string;
    niche?: string;
    language?: string;
    before?: string;
    status?: string;
  }>;
}) {
  const { client, memberId } = await requireMember();
  const rawParams = await searchParams;
  const filters = discoveryFilters(rawParams);
  const { platform, niche, language, cursor } = filters;
  const [{ posts, error, next, hasOAuth, connectedPlatforms }, balance] = await Promise.all([
    readDiscovery(client, memberId, filters),
    readBalance(client, memberId),
  ]);
  const connectedPlatformChoices = Object.fromEntries(
    connectedPlatforms
      .filter((key): key is keyof typeof platforms => Object.hasOwn(platforms, key))
      .map((key) => [key, platforms[key]]),
  ) as Partial<typeof platforms>;

  const filtersQuery = new URLSearchParams();
  if (platform) filtersQuery.set("platform", platform);
  if (niche) filtersQuery.set("niche", niche);
  if (language) filtersQuery.set("language", language);
  const nextQuery = new URLSearchParams(filtersQuery);
  if (next) nextQuery.set("before", next);
  const hasFilters = Boolean(platform || niche || language);

  return (
    <section>
      <div className={ui.pageHeading}>
        <div>
          <h1 className={ui.pageTitle}>Discover posts</h1>
          <p className={ui.pageSubtitle}>
            Open, like, share, or leave feedback to earn <strong>+2 coins</strong> per eligible action.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {balance.data && (
            <Link href="/wallet" className={`${ui.pill} no-underline py-1.5 px-3 text-[0.86rem] tabular-nums`}>
              {balance.data.available} coins
            </Link>
          )}
          <Link className={ui.btnPrimary} href="/listings#new-listing">
            <Icon name="add" size={18} /> Add a post
          </Link>
        </div>
      </div>

      {!hasOAuth && (
        <div className={`${ui.card} mb-5 flex flex-wrap items-center justify-between gap-3 border-accent/30 bg-sky/40`}>
          <div>
            <p className="m-0 text-sm font-bold text-ink">Connect an account to unlock +2 coin rewards</p>
            <p className="m-0 mt-0.5 text-[0.86rem] text-muted">
              You can browse posts freely. Link Instagram (live), Facebook, or YouTube to claim rewards and list posts.
            </p>
          </div>
          <Link className={ui.btnPrimary} href="/profile">
            Connect account
          </Link>
        </div>
      )}

      <StatusMessage
        status={rawParams.status}
        messages={{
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
        }}
      />

      <form
        action="/discover"
        className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-paper p-4 shadow-xs"
      >
        <div className="min-w-[160px] flex-1">
          <label htmlFor="filter-platform" className="mb-1.5 block text-xs font-semibold text-muted">
            Platform
          </label>
          <div className="relative">
            <select
              id="filter-platform"
              name="platform"
              defaultValue={platform ?? ""}
              disabled={connectedPlatforms.length === 0}
              className="h-[40px] w-full appearance-none rounded-lg border border-field-line bg-paper pl-3.5 pr-9 text-sm font-medium text-ink transition-colors hover:border-ink/40 focus:border-accent focus:outline-2 focus:outline-offset-0 focus:outline-accent/20 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="">{connectedPlatforms.length ? "All connected" : "No connected platform"}</option>
              {Object.entries(connectedPlatformChoices).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted"
              viewBox="0 0 20 20"
              fill="none"
            >
              <path d="M5.5 7.75L10 12.25L14.5 7.75" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>

        <div className="min-w-[160px] flex-1">
          <label htmlFor="filter-niche" className="mb-1.5 block text-xs font-semibold text-muted">
            Niche
          </label>
          <div className="relative">
            <select
              id="filter-niche"
              name="niche"
              defaultValue={niche ?? ""}
              className="h-[40px] w-full appearance-none rounded-lg border border-field-line bg-paper pl-3.5 pr-9 text-sm font-medium text-ink transition-colors hover:border-ink/40 focus:border-accent focus:outline-2 focus:outline-offset-0 focus:outline-accent/20"
            >
              <option value="">All niches</option>
              {Object.entries(niches).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted"
              viewBox="0 0 20 20"
              fill="none"
            >
              <path d="M5.5 7.75L10 12.25L14.5 7.75" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>

        <div className="min-w-[160px] flex-1">
          <label htmlFor="filter-language" className="mb-1.5 block text-xs font-semibold text-muted">
            Language
          </label>
          <div className="relative">
            <select
              id="filter-language"
              name="language"
              defaultValue={language ?? ""}
              className="h-[40px] w-full appearance-none rounded-lg border border-field-line bg-paper pl-3.5 pr-9 text-sm font-medium text-ink transition-colors hover:border-ink/40 focus:border-accent focus:outline-2 focus:outline-offset-0 focus:outline-accent/20"
            >
              <option value="">All languages</option>
              {Object.entries(languages).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted"
              viewBox="0 0 20 20"
              fill="none"
            >
              <path d="M5.5 7.75L10 12.25L14.5 7.75" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button className={`${ui.btnPrimary} h-[40px] px-5`}>Apply</button>
          {hasFilters && <Link className={`${ui.btnSecondary} h-[40px] px-4`} href="/discover">Clear</Link>}
        </div>
      </form>

      {error ? (
        <p className="mb-4 rounded-xl bg-error-wash px-4 py-3 text-[0.92rem] font-semibold text-error" role="alert">
          Could not load posts. Refresh to try again.
        </p>
      ) : (
        <>
          {!posts.length && (
            <div className={`${ui.card} my-4`}>
              <h2 className="mb-1 text-xl">{hasFilters ? "No matching posts" : "No posts to discover yet"}</h2>
              <p className="mb-4 text-muted">
                {hasFilters
                  ? "Try clearing or changing your platform, niche or language filters."
                  : "Published posts from other creators will appear here. Your own posts appear under Listings."}
              </p>
              {hasFilters ? (
                <Link className={ui.btnSecondary} href="/discover">Clear filters</Link>
              ) : (
                <Link className={ui.btnSecondary} href="/listings#new-listing">
                  <Icon name="add" size={17} /> Share your first post
                </Link>
              )}
            </div>
          )}

          <ul className="m-0 grid list-none grid-cols-1 gap-5 p-0 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {posts.map((post) => {
              const platformLabel = platforms[readChoice(platforms, post.platform) ?? "youtube"];
              const feedbackOnly = isFeedbackOnlyPlatform(post.platform);
              return (
                <li key={post.id} className={`${ui.card} flex flex-col gap-3 p-4`}>
                  <a
                    href={post.canonical_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group relative block overflow-hidden rounded-xl border border-line bg-sky/40"
                  >
                    {post.preview_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={post.preview_url}
                        alt={post.title}
                        className="aspect-[4/3] w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 px-4 text-center">
                        <PlatformIcon platform={post.platform} size={28} />
                        <span className={ui.pill}>{platformLabel}</span>
                        <span className="text-xs font-medium text-muted">Click to open original post</span>
                      </div>
                    )}
                  </a>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={ui.pill}>
                      <PlatformIcon platform={post.platform} size={13} />
                      {platformLabel}
                    </span>
                    <span className={`${ui.pill} bg-mint text-success`}>
                      +2 coins
                    </span>
                  </div>

                  <div>
                    <h3 className="m-0 line-clamp-2 text-[1rem] leading-snug">{post.title}</h3>
                    <p className="m-0 mt-1 text-xs font-medium text-muted">
                      {niches[readChoice(niches, post.niche) ?? "other"]} ·{" "}
                      {languages[readChoice(languages, post.language) ?? "other"]}
                      {post.creator_name ? ` · By ${post.creator_name}` : ""}
                    </p>
                  </div>

                  <div className="mt-auto grid gap-2 pt-1">
                    {feedbackOnly ? (
                      post.my_feedback_status ? (
                        <div className="rounded-xl bg-mint px-3 py-2 text-xs font-semibold text-success">
                          Feedback rewarded (+2 coins) · {post.feedbacks} total
                        </div>
                      ) : (
                        <form className="grid gap-2" action={engage}>
                          <input type="hidden" name="campaign_id" value={post.id} />
                          <input type="hidden" name="action_kind" value="in_app_feedback" />
                          <input
                            className={`${ui.input} min-h-[36px] text-xs`}
                            name="feedback_text"
                            placeholder="Write genuine feedback (10+ chars)…"
                            minLength={10}
                            maxLength={500}
                            required
                            disabled={!hasOAuth}
                          />
                          <SubmitButton busy="Submitting…" disabled={!hasOAuth}>
                            Post feedback +2 ({post.feedbacks})
                          </SubmitButton>
                        </form>
                      )
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <form action={engage}>
                          <input type="hidden" name="campaign_id" value={post.id} />
                          <input type="hidden" name="action_kind" value="eligible_like" />
                          <input type="hidden" name="platform" value={post.platform} />
                          <input type="hidden" name="provider_media_id" value={post.provider_media_id ?? ""} />
                          <SubmitButton
                            variant={post.my_like_status ? "secondary" : "primary"}
                            busy="Saving…"
                            disabled={!hasOAuth || Boolean(post.my_like_status)}
                          >
                            {actionLabel("Like", post.my_like_status, post.likes)}
                          </SubmitButton>
                        </form>
                        <form action={engage}>
                          <input type="hidden" name="campaign_id" value={post.id} />
                          <input type="hidden" name="action_kind" value="eligible_share" />
                          <SubmitButton
                            variant="secondary"
                            busy="Saving…"
                            disabled={!hasOAuth || Boolean(post.my_share_status)}
                          >
                            {actionLabel("Share", post.my_share_status, post.shares)}
                          </SubmitButton>
                        </form>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <a
                        className="inline-flex items-center gap-1 text-[0.83rem] font-bold text-accent no-underline hover:underline"
                        href={post.canonical_url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open original <Icon name="external" size={14} />
                      </a>
                      <Link className={`${ui.subtleLink} min-h-[32px] text-[0.8rem]`} href={`/report?listing=${post.id}`}>
                        <Icon name="flag" size={13} />
                        <span>Report</span>
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {(cursor || next) && (
            <nav className={ui.navBack} aria-label="Discovery pages">
              {cursor && <Link className={ui.textLink} href={`/discover?${filtersQuery}`}>Back to first page</Link>}
              {next && <Link className={ui.textLink} href={`/discover?${nextQuery}`}>Next page</Link>}
            </nav>
          )}
        </>
      )}
    </section>
  );
}
