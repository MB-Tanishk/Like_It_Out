import Link from "next/link";
import { StatusMessage } from "@/app/fields";
import { ui } from "@/app/ui";
import { Icon } from "@/app/ui-icon";
import { PlatformIcon } from "@/app/platform-icon";
import { isFeedbackOnlyPlatform, languages, niches, platforms, readChoice } from "@/lib/campaigns/listings";
import { discoveryFilters, readDiscovery } from "@/lib/campaigns/discovery";
import { readBalance } from "@/lib/credits/wallet";
import { requireMember } from "@/lib/identity/require-member";
import { DiscoverCoinPill, DiscoverNoticeBanner } from "./engage-actions";
import { DiscoverPostCard } from "./discover-post-card";
import { DiscoverServiceBar } from "./discover-service-bar";

const ALLOWED_SERVICES = new Set([
  "like",
  "share",
  "comment",
  "follow",
  "subscribe",
  "view",
  "save",
  "repost",
  "story",
  "combo",
]);

function postMatchesServices(platform: string, selectedServices: string[]): boolean {
  if (selectedServices.length === 0) return true;
  const feedbackOnly = isFeedbackOnlyPlatform(platform);
  return selectedServices.some((service) => {
    if (service === "comment") return true;
    if (service === "like" || service === "share" || service === "combo") {
      return !feedbackOnly;
    }
    // Follow / Subscribe / View / Save / Repost / Story orders require per-order service metadata.
    return false;
  });
}

export const dynamic = "force-dynamic";
export const metadata = { title: "Discover" };

export default async function DiscoveryPage({
  searchParams,
}: {
  searchParams: Promise<{
    platform?: string;
    service?: string;
    niche?: string;
    language?: string;
    before?: string;
    status?: string;
  }>;
}) {
  const { client, memberId } = await requireMember();
  const rawParams = await searchParams;
  const activeServices = (rawParams.service ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => ALLOWED_SERVICES.has(s));
  const filters = discoveryFilters(rawParams);
  const { platform, niche, language, cursor } = filters;
  const [{ posts: allPosts, error, next, hasOAuth, connectedPlatforms }, balance] = await Promise.all([
    readDiscovery(client, memberId, filters),
    readBalance(client, memberId),
  ]);
  const posts = allPosts.filter((post) => postMatchesServices(post.platform, activeServices));

  const activePlatformTab: "all" | "instagram" | "youtube" | "facebook" =
    platform === "instagram" || platform === "youtube" || platform === "facebook"
      ? platform
      : "all";
  const isSelectedPlatformDisconnected =
    activePlatformTab !== "all" && !connectedPlatforms.includes(activePlatformTab);
  const selectedPlatformLabel =
    activePlatformTab === "instagram"
      ? "Instagram"
      : activePlatformTab === "youtube"
        ? "YouTube"
        : "Facebook";
  const selectedPlatformConnectHref =
    activePlatformTab === "instagram"
      ? "/api/integrations/meta/instagram/connect"
      : activePlatformTab === "youtube"
        ? "/api/integrations/google/youtube/connect"
        : "/profile";

  const filtersQuery = new URLSearchParams();
  if (platform) filtersQuery.set("platform", platform);
  if (activeServices.length > 0) filtersQuery.set("service", activeServices.join(","));
  if (niche) filtersQuery.set("niche", niche);
  if (language) filtersQuery.set("language", language);
  const nextQuery = new URLSearchParams(filtersQuery);
  if (next) nextQuery.set("before", next);
  const hasFilters = Boolean(platform || niche || language || activeServices.length > 0);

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
          {balance.data && <DiscoverCoinPill initialBalance={balance.data.available} />}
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

      <DiscoverNoticeBanner />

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

      <DiscoverServiceBar
        activePlatform={activePlatformTab}
        activeServices={activeServices}
        niche={niche}
        language={language}
      >

      {isSelectedPlatformDisconnected ? (
        <div className={`${ui.card} my-4 flex flex-wrap items-center justify-between gap-4`}>
          <div className="flex items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-line bg-page">
              <PlatformIcon platform={activePlatformTab} size={22} />
            </div>
            <div>
              <h2 className="m-0 text-base font-bold text-ink">
                Please connect your {selectedPlatformLabel} account
              </h2>
              <p className="m-0 mt-0.5 text-sm text-muted">
                {activePlatformTab === "facebook"
                  ? "Facebook account linking is coming soon. Connect Instagram or YouTube from your Profile to see orders."
                  : `Connect your ${selectedPlatformLabel} account to view and complete ${selectedPlatformLabel} orders.`}
              </p>
            </div>
          </div>
          {activePlatformTab === "facebook" ? (
            <Link className={ui.btnSecondary} href="/profile">
              Go to Profile
            </Link>
          ) : (
            <a className={ui.btnPrimary} href={selectedPlatformConnectHref}>
              Connect {selectedPlatformLabel}
            </a>
          )}
        </div>
      ) : error ? (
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

          <ul className="m-0 grid list-none grid-cols-1 gap-3.5 p-0 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {posts.map((post) => {
              const platformLabel = platforms[readChoice(platforms, post.platform) ?? "youtube"];
              const nicheLabel = niches[readChoice(niches, post.niche) ?? "other"];
              const languageLabel = languages[readChoice(languages, post.language) ?? "other"];
              const feedbackOnly = isFeedbackOnlyPlatform(post.platform);
              return (
                <DiscoverPostCard
                  key={post.id}
                  hasOAuth={hasOAuth}
                  post={{
                    id: post.id,
                    title: post.title,
                    canonical_url: post.canonical_url,
                    platform: post.platform,
                    platformLabel,
                    nicheLabel,
                    languageLabel,
                    creator_name: post.creator_name,
                    preview_url: post.preview_url,
                    provider_media_id: post.provider_media_id ?? null,
                    feedbackOnly,
                    likes: post.likes,
                    shares: post.shares,
                    feedbacks: post.feedbacks,
                    my_like_status: post.my_like_status,
                    my_share_status: post.my_share_status,
                    my_feedback_status: post.my_feedback_status,
                  }}
                />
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
      </DiscoverServiceBar>
    </section>
  );
}
