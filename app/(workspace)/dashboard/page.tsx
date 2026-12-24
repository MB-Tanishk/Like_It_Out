import Link from "next/link";
import { redirect } from "next/navigation";
import { languages, niches } from "@/lib/campaigns/listings";
import { getMember } from "@/lib/identity/member";
import { readUserMetadataProfile } from "@/lib/identity/profile";
import { readBalance } from "@/lib/credits/wallet";
import { signOut } from "@/app/sign-in/actions";
import { ui } from "@/app/ui";
import { Icon } from "@/app/ui-icon";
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
          <p className="mb-4 font-medium text-muted" role="status">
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
  const [balance, listings, profile, igConn] = await Promise.all([
    readBalance(client, account.id),
    client.from("campaigns").select("id", { count: "exact", head: true }).eq("owner_id", account.id).eq("state", "active"),
    client.from("creator_profiles").select("display_name").eq("user_id", account.id).maybeSingle(),
    client.from("social_connections").select("provider_username").eq("user_id", account.id).eq("provider", "instagram").maybeSingle(),
  ]);
  const staff = account.roles.some((role) => role === "admin" || role === "super_admin" || role === "moderator");
  const metadataProfile = readUserMetadataProfile(account.userMetadata);

  return (
    <section aria-labelledby="dashboard-heading">
      <div className={ui.pageHeading}>
        <div>
          <span className={`${ui.pill} mb-2 bg-sunburst`}>Creator workspace</span>
          <h1 id="dashboard-heading" className={ui.pageTitle}>
            {profile.data ? `Welcome, ${profile.data.display_name}` : "Overview"}
          </h1>
          <p className={ui.pageSubtitle}>Signed in as {account.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/discover" className={ui.btnPrimary}>
            <Icon name="discover" size={17} /> Browse feed
          </Link>
          <Link href="/listings" className={ui.btnSecondary}>
            <Icon name="listings" size={17} /> Manage listings
          </Link>
        </div>
      </div>

      {auth === "signout-unavailable" && (
        <p className="mb-4 rounded-[18px] border border-carbon bg-sky px-4 py-3 text-[0.9rem] font-bold text-carbon" role="alert">
          Sign-out could not finish. Try again when the service is available.
        </p>
      )}
      {auth === "password-updated" && (
        <p className="mb-4 rounded-[18px] border border-carbon bg-mint px-4 py-3 text-[0.9rem] font-bold text-carbon" role="status">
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

      {/* Full-width sticker bento grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Link
          href="/wallet"
          className="flex flex-col justify-between gap-4 rounded-[24px] border border-carbon bg-sunburst p-6 no-underline transition-colors hover:bg-lavender"
        >
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-carbon bg-paper px-3 py-1 text-xs font-bold uppercase tracking-[0.03em] text-carbon">
            <Icon name="wallet" size={14} /> Wallet balance
          </span>
          <strong className="font-display text-[3.4rem] leading-[0.85] font-bold tabular-nums text-carbon">
            {balance.data ? balance.data.available : "—"}
            <span className="ml-2 text-[1.4rem] uppercase">coins</span>
          </strong>
          <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.03em] text-carbon">
            View ledger <Icon name="arrow" size={15} />
          </span>
        </Link>

        <Link
          href="/listings"
          className="flex flex-col justify-between gap-4 rounded-[24px] border border-carbon bg-lavender p-6 no-underline transition-colors hover:bg-sky"
        >
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-carbon bg-paper px-3 py-1 text-xs font-bold uppercase tracking-[0.03em] text-carbon">
            <Icon name="listings" size={14} /> Active listings
          </span>
          <strong className="font-display text-[3.4rem] leading-[0.85] font-bold tabular-nums text-carbon">
            {listings.count !== null && !listings.error ? listings.count : "—"}
            <span className="ml-2 text-[1.4rem] uppercase">posts</span>
          </strong>
          <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.03em] text-carbon">
            Manage posts <Icon name="arrow" size={15} />
          </span>
        </Link>

        <Link
          href="/profile"
          className="flex flex-col justify-between gap-4 rounded-[24px] border border-carbon bg-mint p-6 no-underline transition-colors hover:bg-sunburst"
        >
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-carbon bg-paper px-3 py-1 text-xs font-bold uppercase tracking-[0.03em] text-carbon">
            <Icon name="profile" size={14} /> Instagram
          </span>
          <strong className="font-display text-[2rem] leading-[0.95] font-bold uppercase text-carbon">
            {igConn.data?.provider_username ? `@${igConn.data.provider_username}` : "Not linked"}
          </strong>
          <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.03em] text-carbon">
            {igConn.data ? "Manage account" : "Connect now"} <Icon name="arrow" size={15} />
          </span>
        </Link>

        <div className="flex flex-col justify-between gap-4 rounded-[24px] border border-carbon bg-violet p-6 text-paper">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-carbon bg-paper px-3 py-1 text-xs font-bold uppercase tracking-[0.03em] text-carbon">
            Earn +2 coins
          </span>
          <p className="m-0 font-display text-[1.9rem] leading-[0.95] font-bold uppercase text-paper">
            Like or share posts from other creators
          </p>
          <Link
            href="/discover"
            className="inline-flex w-fit items-center gap-1.5 rounded-full border border-carbon bg-paper px-4 py-2 text-xs font-bold uppercase tracking-[0.03em] text-carbon no-underline hover:bg-sunburst"
          >
            Open discovery <Icon name="arrow" size={14} />
          </Link>
        </div>
      </div>

      {/* Quick actions */}
      <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        <Link
          href="/discover"
          className="flex min-h-[60px] items-center justify-between rounded-[20px] border border-carbon bg-paper px-5 py-4 text-sm font-bold tracking-[0.02em] uppercase text-carbon no-underline transition-colors hover:bg-mint"
        >
          <span>Explore discovery feed</span>
          <Icon name="arrow" size={18} />
        </Link>
        <Link
          href="/listings"
          className="flex min-h-[60px] items-center justify-between rounded-[20px] border border-carbon bg-paper px-5 py-4 text-sm font-bold tracking-[0.02em] uppercase text-carbon no-underline transition-colors hover:bg-lavender"
        >
          <span>Publish from Instagram</span>
          <Icon name="arrow" size={18} />
        </Link>
        <Link
          href={staff ? "/moderation" : "/profile"}
          className="flex min-h-[60px] items-center justify-between rounded-[20px] border border-carbon bg-paper px-5 py-4 text-sm font-bold tracking-[0.02em] uppercase text-carbon no-underline transition-colors hover:bg-sunburst"
        >
          <span>{staff ? "Moderation queue" : "Account settings"}</span>
          <Icon name="arrow" size={18} />
        </Link>
      </div>
    </section>
  );
}
