import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { languages, niches } from "@/lib/campaigns/listings";
import { getMember } from "@/lib/identity/member";
import { readUserMetadataProfile } from "@/lib/identity/profile";
import { readBalance } from "@/lib/credits/wallet";
import { sendWelcomeAndCoinsEmails } from "@/lib/integrations/supermailbox-auth-hook";
import { getAppOrigin } from "@/lib/supabase/config";
import { signOut } from "@/app/sign-in/actions";
import { ui } from "@/app/ui";
import { CoinIcon } from "@/app/coin-icon";
import { Icon } from "@/app/ui-icon";
import { PlatformIcon } from "@/app/platform-icon";
import { SubmitButton } from "@/app/submit-button";
import { OnboardingCard } from "./onboarding-card";

export const dynamic = "force-dynamic";
export const metadata = { title: "Overview" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ auth?: string }> }) {
  const member = await getMember();
  const { auth } = await searchParams;
  if (member.status === "unauthenticated") redirect("/sign-in?status=session-required");

  if (member.status !== "active") {
    return (
      <section>
        <div className={ui.pageHeading}>
          <h1 className={ui.pageTitle}>Overview</h1>
        </div>
        <div className={`${ui.card} my-4`}>
          <p className="mb-4 text-muted" role="status">
            {member.status === "forbidden" ? "Your account is suspended." : "Your account details are temporarily unavailable."}
          </p>
          {member.status === "unavailable" && (
            <a className={ui.btnSecondary} href="/dashboard">Retry session check</a>
          )}
          {member.status === "forbidden" && (
            <form action={signOut}>
              <SubmitButton variant="secondary" busy="Signing out…">Sign out</SubmitButton>
            </form>
          )}
        </div>
      </section>
    );
  }

  const { account, client } = member;
  const [balance, listings, profile, authUser, igConn] = await Promise.all([
    readBalance(client, account.id),
    client.from("campaigns").select("id", { count: "exact", head: true }).eq("owner_id", account.id).eq("state", "active"),
    client.from("creator_profiles").select("display_name").eq("user_id", account.id).maybeSingle(),
    client.auth.getUser(),
    client.from("social_connections").select("provider_username").eq("user_id", account.id).eq("provider", "instagram").maybeSingle(),

  ]);
  const staff = account.roles.some((role) => role === "admin" || role === "super_admin" || role === "moderator");
  const metadataProfile = readUserMetadataProfile(account.userMetadata);

  const verifiedUser = authUser.data.user;
  const appOrigin = getAppOrigin()?.origin;
  if (verifiedUser?.email && verifiedUser.email_confirmed_at && appOrigin) {
    const confirmedMs = Date.parse(verifiedUser.email_confirmed_at);
    const withinFirstDay = Number.isFinite(confirmedMs) && Date.now() - confirmedMs < 24 * 60 * 60_000;
    if (withinFirstDay) {
      const displayName = profile.data?.display_name || metadataProfile.displayName || undefined;
      after(() =>
        sendWelcomeAndCoinsEmails({
          userId: verifiedUser.id,
          email: verifiedUser.email!,
          displayName,
          appOrigin,
        }),
      );
    }
  }

  return (
    <section aria-labelledby="dashboard-heading">
      <div className={ui.pageHeading}>
        <div>
          <h1 id="dashboard-heading" className={ui.pageTitle}>
            {profile.data ? `Welcome back, ${profile.data.display_name}` : "Overview"}
          </h1>
          <p className={ui.pageSubtitle}>{account.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/discover" className={ui.btnPrimary}>
            <Icon name="discover" size={16} /> Browse feed
          </Link>
          <Link href="/listings" className={ui.btnSecondary}>
            <Icon name="listings" size={16} /> Manage listings
          </Link>
        </div>
      </div>

      {auth === "signout-unavailable" && (
        <p className="mb-4 rounded-lg border border-line bg-sky px-4 py-3 text-[0.88rem] font-medium text-ink" role="alert">
          Sign-out could not finish. Try again when the service is available.
        </p>
      )}
      {auth === "password-updated" && (
        <p className="mb-4 rounded-lg border border-success/20 bg-mint px-4 py-3 text-[0.88rem] font-medium text-success" role="status">
          Your password has been updated.
        </p>
      )}

      {!profile.data && !profile.error && (
        <OnboardingCard
          email={account.email}
          initialDisplayName={metadataProfile.displayName}
          initialPhoneNumber={metadataProfile.phoneNumber}
          initialNiche={metadataProfile.niche}
          initialLanguage={metadataProfile.language}
          initialIsPublic={metadataProfile.isPublic}
          niches={niches}
          languages={languages}
        />
      )}

      {/* Clean KPI grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/wallet" className={`${ui.card} flex flex-col justify-between gap-3 no-underline transition-colors hover:border-field-line`}>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
            <Icon name="wallet" size={15} /> Available balance
          </span>
          <strong className="inline-flex items-center gap-2 text-[2rem] leading-none font-bold tracking-tight tabular-nums text-ink">
            <CoinIcon size={24} />
            {balance.data ? balance.data.available : "—"}
            <span className="text-sm font-medium text-muted">coins</span>
          </strong>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
            View ledger <Icon name="arrow" size={13} />
          </span>
        </Link>

        <Link href="/listings" className={`${ui.card} flex flex-col justify-between gap-3 no-underline transition-colors hover:border-field-line`}>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
            <Icon name="listings" size={15} /> Active listings
          </span>
          <strong className="text-[2rem] leading-none font-bold tracking-tight tabular-nums text-ink">
            {listings.count !== null && !listings.error ? listings.count : "—"}
            <span className="ml-1.5 text-sm font-medium text-muted">posts</span>
          </strong>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
            Manage posts <Icon name="arrow" size={13} />
          </span>
        </Link>

        <Link href="/profile" className={`${ui.card} flex flex-col justify-between gap-3 no-underline transition-colors hover:border-field-line`}>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
            <PlatformIcon platform="instagram" size={14} /> Connected Instagram
          </span>
          <strong className="truncate text-[1.25rem] leading-tight font-bold text-ink">
            {igConn.data?.provider_username ? `@${igConn.data.provider_username}` : "Not connected"}
          </strong>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
            {igConn.data ? "Manage account" : "Connect account"} <Icon name="arrow" size={13} />
          </span>
        </Link>

        <div className={`${ui.card} flex flex-col justify-between gap-3 bg-lavender/60`}>
          <span className="text-xs font-semibold text-accent">Rewards</span>
          <p className="m-0 text-[0.95rem] font-semibold leading-snug text-ink">
            Earn +2 coins for every eligible like, share, or feedback.
          </p>
          <Link href="/discover" className="inline-flex items-center gap-1 text-xs font-semibold text-accent no-underline hover:underline">
            Open discovery <Icon name="arrow" size={13} />
          </Link>
        </div>
      </div>

      {/* Quick actions */}
      <div className="mt-6">
        <h2 className={`${ui.sectionTitle} mb-3`}>Quick actions</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Link href="/discover" className={`${ui.listCard} flex items-center justify-between text-sm font-semibold text-ink no-underline`}>
            <span>Explore discovery feed</span>
            <Icon name="arrow" size={16} />
          </Link>
          <Link href="/listings" className={`${ui.listCard} flex items-center justify-between text-sm font-semibold text-ink no-underline`}>
            <span>Publish from Instagram</span>
            <Icon name="arrow" size={16} />
          </Link>
          <Link href={staff ? "/moderation" : "/profile"} className={`${ui.listCard} flex items-center justify-between text-sm font-semibold text-ink no-underline`}>
            <span>{staff ? "Moderation queue" : "Account settings"}</span>
            <Icon name="arrow" size={16} />
          </Link>
        </div>
      </div>
    </section>
  );
}
