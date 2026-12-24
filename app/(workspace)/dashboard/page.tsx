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
        <h1 className={ui.pageTitle}>Your dashboard</h1>
        <div className={`${ui.card} my-4`}>
          <p className="mb-3 text-muted" role="status">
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
        {auth === "signout-unavailable" && (
          <p className="mb-4 rounded-xl bg-sky px-4 py-3 text-[0.92rem] font-semibold text-ink" role="alert">
            Sign-out could not finish. Try again when the service is available.
          </p>
        )}
      </section>
    );
  }

  const { account, client } = member;
  const [balance, listings, profile, authUser] = await Promise.all([
    readBalance(client, account.id),
    client.from("campaigns").select("id", { count: "exact", head: true }).eq("owner_id", account.id).eq("state", "active"),
    client.from("creator_profiles").select("display_name").eq("user_id", account.id).maybeSingle(),
    client.auth.getUser(),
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
            {profile.data ? `Welcome, ${profile.data.display_name}` : "Your dashboard"}
          </h1>
          <p className={ui.pageSubtitle}>Signed in as {account.email}</p>
        </div>
        <form action={signOut}>
          <SubmitButton variant="secondary" busy="Signing out…">Sign out</SubmitButton>
        </form>
      </div>

      {auth === "signout-unavailable" && (
        <p className="mb-4 rounded-xl bg-sky px-4 py-3 text-[0.92rem] font-semibold text-ink" role="alert">
          Sign-out could not finish. Try again when the service is available.
        </p>
      )}
      {auth === "password-updated" && (
        <p className="mb-4 rounded-xl bg-mint px-4 py-3 text-[0.92rem] font-semibold text-success" role="status">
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="rounded-2xl border border-line bg-sky p-5 sm:p-7">
          <h2 className="mb-1.5 text-2xl">Share your next post</h2>
          <p className="mb-5 max-w-[34ch] text-ink/85">Add a public link to put your work in front of other creators.</p>
          <Link href="/listings#new-listing" className={ui.btnPrimary}>
            <Icon name="add" size={18} /> Add a post
          </Link>
        </div>

        <Link
          href="/wallet"
          className="grid content-between gap-2 rounded-2xl border border-line bg-lavender p-5 no-underline transition-colors hover:border-accent sm:p-7"
        >
          <span className="flex items-center gap-2 text-sm font-extrabold text-ink">
            <Icon name="wallet" /> Wallet
          </span>
          <strong className="text-[2rem] leading-tight tracking-tight tabular-nums text-ink">
            {balance.data ? `${balance.data.available} coins` : "View wallet"}
          </strong>
          <span className="flex items-center gap-1.5 text-sm font-extrabold text-accent">
            Transaction history <Icon name="arrow" size={17} />
          </span>
        </Link>
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-paper divide-y divide-line">
        <Link
          href="/listings"
          className="flex min-h-[54px] items-center gap-2.5 px-4 py-3 font-bold text-ink no-underline transition-colors hover:bg-page hover:text-accent"
        >
          <span>My listings</span>
          <small className="font-semibold text-muted">
            {listings.count !== null && !listings.error ? `${listings.count} active` : "View listings"}
          </small>
          <span className="ml-auto text-muted"><Icon name="arrow" size={18} /></span>
        </Link>
        <Link
          href="/discover"
          className="flex min-h-[54px] items-center gap-2.5 px-4 py-3 font-bold text-ink no-underline transition-colors hover:bg-page hover:text-accent"
        >
          <span>Explore discovery</span>
          <span className="ml-auto text-muted"><Icon name="arrow" size={18} /></span>
        </Link>
        {!profile.data && !profile.error && (
          <Link
            href="/profile"
            className="flex min-h-[54px] items-center gap-2.5 px-4 py-3 font-bold text-ink no-underline transition-colors hover:bg-page hover:text-accent"
          >
            <span>Set up your creator profile</span>
            <span className="ml-auto text-muted"><Icon name="arrow" size={18} /></span>
          </Link>
        )}
        {staff && (
          <Link
            href="/moderation"
            className="flex min-h-[54px] items-center gap-2.5 px-4 py-3 font-bold text-ink no-underline transition-colors hover:bg-page hover:text-accent"
          >
            <span>Moderation queue</span>
            <span className="ml-auto text-muted"><Icon name="arrow" size={18} /></span>
          </Link>
        )}
      </div>
    </section>
  );
}
