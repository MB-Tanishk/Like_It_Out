import Link from "next/link";
import { redirect } from "next/navigation";
import { ChoiceField, StatusMessage } from "@/app/fields";
import { SubmitButton } from "@/app/submit-button";
import { ui } from "@/app/ui";
import { Icon } from "@/app/ui-icon";
import { languages, niches, platforms, readChoice } from "@/lib/campaigns/listings";
import { discoveryFilters, readDiscovery } from "@/lib/campaigns/discovery";
import { readBalance } from "@/lib/credits/wallet";
import { requireMember } from "@/lib/identity/require-member";

export const dynamic = "force-dynamic";
export const metadata = { title: "Discover" };

async function engage(form: FormData) {
  "use server";
  const { client } = await requireMember();
  const campaignId = String(form.get("campaign_id") ?? "").trim();
  const actionKind = String(form.get("action_kind") ?? "").trim();
  if (!campaignId || (actionKind !== "eligible_like" && actionKind !== "eligible_share")) {
    redirect("/discover?status=failed");
  }

  const { data, error } = await client.rpc("record_campaign_engagement", {
    p_campaign_id: campaignId,
    p_action_kind: actionKind,
  });

  if (error) {
    if (error.code === "PT409") redirect("/discover?status=owner-insufficient");
    if (error.code === "23514") redirect("/discover?status=self-blocked");
    redirect("/discover?status=failed");
  }

  const status = (data as { status?: string } | null)?.status;
  if (status === "already_recorded") redirect("/discover?status=already");
  redirect(actionKind === "eligible_share" ? "/discover?status=shared" : "/discover?status=liked");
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
  const [{ posts, error, next }, balance] = await Promise.all([
    readDiscovery(client, memberId, filters),
    readBalance(client, memberId),
  ]);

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
            Open, like, or share creators&apos; posts to earn <strong>+2 coins</strong> per eligible action.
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

      <StatusMessage
        status={rawParams.status}
        messages={{
          liked: "Like recorded! +2 coins added to your wallet.",
          shared: "Share recorded! +2 coins added to your wallet.",
          already: "You already claimed the coin reward for this action.",
          "owner-insufficient": "This post owner does not have enough coins right now for a reward.",
          "self-blocked": "You cannot earn coins on your own post.",
          failed: "Could not record your action. Please try again.",
        }}
      />

      <form
        action="/discover"
        className={`${ui.card} mb-5 grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]`}
      >
        <ChoiceField name="platform" label="Platform" choices={platforms} defaultValue={platform ?? ""} optional />
        <ChoiceField name="niche" label="Niche" choices={niches} defaultValue={niche ?? ""} optional />
        <ChoiceField name="language" label="Language" choices={languages} defaultValue={language ?? ""} optional />
        <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-1">
          <button className={ui.btnPrimary}>Apply</button>
          {hasFilters && <Link className={ui.btnQuiet} href="/discover">Clear</Link>}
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

          <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => {
              const platformLabel = platforms[readChoice(platforms, post.platform) ?? "youtube"];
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
                      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 px-4 text-center">
                        <span className={ui.pill}>{platformLabel}</span>
                        <span className="text-xs font-semibold text-muted">Click to open original post</span>
                      </div>
                    )}
                  </a>

                  <div className="flex items-center justify-between gap-2">
                    <span className={ui.pill}>{platformLabel}</span>
                    <span className="text-xs font-semibold text-muted">
                      {niches[readChoice(niches, post.niche) ?? "other"]} ·{" "}
                      {languages[readChoice(languages, post.language) ?? "other"]}
                    </span>
                  </div>

                  <div>
                    <h3 className="m-0 line-clamp-2 text-[1rem] leading-snug">{post.title}</h3>
                    {post.creator_name && (
                      <p className="m-0 mt-1 text-xs font-medium text-muted">By {post.creator_name}</p>
                    )}
                  </div>

                  <div className="mt-auto grid gap-2 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                      <form action={engage}>
                        <input type="hidden" name="campaign_id" value={post.id} />
                        <input type="hidden" name="action_kind" value="eligible_like" />
                        <SubmitButton
                          variant={post.liked_by_me ? "secondary" : "primary"}
                          busy="Saving…"
                          disabled={post.liked_by_me}
                        >
                          {post.liked_by_me ? `Liked (${post.likes})` : `Like +2 (${post.likes})`}
                        </SubmitButton>
                      </form>
                      <form action={engage}>
                        <input type="hidden" name="campaign_id" value={post.id} />
                        <input type="hidden" name="action_kind" value="eligible_share" />
                        <SubmitButton
                          variant="secondary"
                          busy="Saving…"
                          disabled={post.shared_by_me}
                        >
                          {post.shared_by_me ? `Shared (${post.shares})` : `Share +2 (${post.shares})`}
                        </SubmitButton>
                      </form>
                    </div>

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
