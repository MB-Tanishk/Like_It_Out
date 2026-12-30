import Link from "next/link";
import { redirect } from "next/navigation";
import { StatusMessage } from "@/app/fields";
import { PasswordInput } from "@/app/password-input";
import { updatePassword } from "@/app/sign-in/actions";
import { SubmitButton } from "@/app/submit-button";
import { PlatformIcon } from "@/app/platform-icon";
import { CoinIcon } from "@/app/coin-icon";
import { ui } from "@/app/ui";
import { languages, niches, readChoice } from "@/lib/campaigns/listings";
import { readBalance } from "@/lib/credits/wallet";
import { normalizePhoneNumber, profileValues, readUserMetadataProfile, saveCreatorProfile } from "@/lib/identity/profile";
import { requireMember } from "@/lib/identity/require-member";

export const dynamic = "force-dynamic";
export const metadata = { title: "Creator profile" };

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "C";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

const selectClass =
  "h-[42px] w-full appearance-none rounded-lg border border-field-line bg-paper pl-3.5 pr-9 text-sm font-medium text-ink transition-colors hover:border-ink/40 focus:border-accent focus:outline-2 focus:outline-offset-0 focus:outline-accent/20";

async function saveProfile(form: FormData) {
  "use server";
  const { client, memberId } = await requireMember();
  const values = profileValues({
    display_name: form.get("display_name"),
    niche: form.get("niche"),
    language: form.get("language"),
    is_public: form.get("is_public") === "on",
  });
  const rawPhone = String(form.get("phone_number") ?? "").trim();
  const phoneNumber = rawPhone ? normalizePhoneNumber(rawPhone) : "";
  if (!values || (rawPhone && !phoneNumber)) redirect("/profile?status=invalid");

  const { data, error } = await saveCreatorProfile(client, memberId, values);
  if (error || !data) redirect("/profile?status=failed");

  await client.auth.updateUser({
    data: {
      display_name: values.display_name,
      phone_number: phoneNumber,
      niche: values.niche,
      language: values.language,
      is_public: values.is_public,
    },
  });
  redirect("/profile?status=saved");
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; instagram?: string; youtube?: string; facebook?: string }>;
}) {
  const { client, memberId, userMetadata } = await requireMember();
  const { status, instagram, youtube, facebook } = await searchParams;
  const [{ data, error }, igConnection, ytConnection, fbConnection, balance] = await Promise.all([
    client.from("creator_profiles").select("*").eq("user_id", memberId).maybeSingle(),
    client
      .from("social_connections")
      .select("provider_user_id, provider_username, account_type, connected_at")
      .eq("user_id", memberId)
      .eq("provider", "instagram")
      .maybeSingle(),
    client
      .from("social_connections")
      .select("provider_user_id, provider_username, account_type, connected_at")
      .eq("user_id", memberId)
      .eq("provider", "youtube")
      .maybeSingle(),
    client
      .from("social_connections")
      .select("provider_user_id, provider_username, account_type, connected_at")
      .eq("user_id", memberId)
      .eq("provider", "facebook")
      .maybeSingle(),
    readBalance(client, memberId),
  ]);
  const metadataProfile = readUserMetadataProfile(userMetadata);
  const displayName = data?.display_name ?? metadataProfile.displayName ?? "Creator";
  const nicheKey = readChoice(niches, data?.niche ?? metadataProfile.niche) ?? "lifestyle";
  const languageKey = readChoice(languages, data?.language ?? metadataProfile.language) ?? "en";
  const isPublic = Boolean(data?.is_public);
  const igUsername = igConnection.data?.provider_username ?? null;
  const ytUsername = ytConnection.data?.provider_username ?? null;
  const fbUsername = fbConnection.data?.provider_username ?? null;

  return (
    <section className="space-y-5">
      <StatusMessage
        status={status}
        messages={{
          invalid: "Check your profile details.",
          failed: "Could not save your profile. Try again.",
          saved: "Profile saved.",
          "weak-password": "Password must be at least 8 characters long.",
          "password-mismatch": "Passwords did not match. Enter the same password twice.",
          unavailable: "Password update is temporarily unavailable. Try again.",
          "password-updated": "Password updated successfully.",
        }}
      />

      <StatusMessage
        status={youtube}
        messages={{
          connected: "YouTube channel connected.",
          disconnected: "YouTube channel disconnected.",
          denied: "YouTube connection was cancelled.",
          duplicate: "That YouTube channel is already linked to another Like It Out member.",
          "no-channel": "No YouTube channel was found on that Google account.",
          expired: "Your YouTube connection link expired. Please try again.",
          invalid: "Invalid YouTube connection response. Please try again.",
          unconfigured: "YouTube OAuth is not configured on this environment yet.",
          failed: "Could not update your YouTube connection. Please try again.",
        }}
      />

      <StatusMessage
        status={facebook}
        messages={{
          connected: "Facebook Page connected.",
          disconnected: "Facebook Page disconnected.",
          denied: "Facebook connection was cancelled.",
          duplicate: "That Facebook Page is already linked to another Like It Out member.",
          "no-page":
            "No Facebook Page was found or selected during login. Make sure you own a Facebook Page and grant access to it.",
          expired: "Your Facebook connection session expired. Please try again.",
          invalid: "Invalid Facebook connection response. Please try again.",
          unconfigured: "Facebook linking is not configured on this environment yet.",
          failed: "Could not complete Facebook connection. Please try again.",
        }}
      />

      <StatusMessage
        status={instagram}
        messages={{
          connected: "Instagram account connected.",
          disconnected: "Instagram account disconnected.",
          denied: "Instagram connection was cancelled.",
          duplicate: "That Instagram account is already linked to another Like It Out member.",
          expired: "Your Instagram connection session expired. Try connecting again.",
          invalid: "Invalid Instagram callback request. Try again.",
          "no-instagram-account":
            "No Instagram Business or Creator account linked to a Facebook Page was found. Link your Instagram account to a Facebook Page (and select it during approval) and try again.",
          unconfigured: "Instagram linking is not configured on this environment yet.",
          failed: "Could not complete Instagram connection. Try again.",
        }}
      />

      {error ? (
        <div className="rounded-xl border border-error/20 bg-error-wash px-4 py-3 text-sm font-medium text-error">
          Could not load your profile. Refresh to try again.
        </div>
      ) : (
        <>
          {/* Hero Creator Identity Card */}
          <div className="relative overflow-hidden rounded-2xl border border-line bg-paper p-5 shadow-xs sm:p-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full bg-[#FF6A1A]/10 blur-2xl"
            />
            <div className="relative flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-4">
                <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-[#16131E] text-xl font-bold tracking-tight text-[#FBF8F3] ring-4 ring-[#FF6A1A]/15">
                  {initialsOf(displayName)}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="m-0 truncate text-xl font-bold tracking-tight text-ink sm:text-2xl">
                      {displayName}
                    </h1>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[0.72rem] font-semibold ${
                        isPublic ? "bg-mint text-success" : "bg-sky text-muted"
                      }`}
                    >
                      <span
                        className={`size-1.5 rounded-full ${isPublic ? "bg-success" : "bg-muted/60"}`}
                      />
                      {isPublic ? "Public in discovery" : "Private profile"}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-medium text-muted">
                    <span>{niches[nicheKey]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{languages[languageKey]}</span>
                    {igUsername ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-ink">
                          <PlatformIcon platform="instagram" size={13} />
                          @{igUsername}
                        </span>
                      </>
                    ) : (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#FF6A1A]">Instagram not linked</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {balance.data && (
                  <Link
                    href="/wallet"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-page px-3.5 py-2 text-sm font-semibold text-ink no-underline tabular-nums transition-colors hover:border-ink/30"
                  >
                    <CoinIcon size={16} />
                    {balance.data.available} coins
                  </Link>
                )}
                <Link
                  href="/discover"
                  className={ui.btnSecondary}
                >
                  Browse Discover
                </Link>
              </div>
            </div>
          </div>

          {/* Main 2-column Settings Grid */}
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]">
            {/* Left: Profile Details Form */}
            <form
              action={saveProfile}
              className="overflow-hidden rounded-2xl border border-line bg-paper shadow-xs"
            >
              <div className="border-b border-line px-5 py-4 sm:px-6">
                <h2 className="m-0 text-[1rem] font-semibold text-ink">Profile details</h2>
                <p className="m-0 mt-0.5 text-xs text-muted">
                  Manage your creator identity, content focus, and discovery visibility.
                </p>
              </div>

              <div className="grid gap-4 p-5 sm:p-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="grid gap-1.5 text-xs font-semibold text-muted">
                    <span>Display name</span>
                    <input
                      className="h-[42px] w-full rounded-lg border border-field-line bg-paper px-3.5 text-sm font-medium text-ink transition-colors placeholder:text-muted/60 hover:border-ink/40 focus:border-accent focus:outline-2 focus:outline-offset-0 focus:outline-accent/20"
                      name="display_name"
                      defaultValue={data?.display_name ?? metadataProfile.displayName}
                      placeholder="Your creator name"
                      required
                      maxLength={80}
                    />
                  </label>

                  <label className="grid gap-1.5 text-xs font-semibold text-muted">
                    <span>Mobile number (private)</span>
                    <input
                      className="h-[42px] w-full rounded-lg border border-field-line bg-paper px-3.5 text-sm font-medium text-ink transition-colors placeholder:text-muted/60 hover:border-ink/40 focus:border-accent focus:outline-2 focus:outline-offset-0 focus:outline-accent/20"
                      name="phone_number"
                      type="tel"
                      placeholder="+91 98765 43210"
                      defaultValue={metadataProfile.phoneNumber}
                      maxLength={20}
                    />
                  </label>
                </div>
                <p className="-mt-2 m-0 text-[0.74rem] text-muted">
                  Your mobile number stays strictly private — never shown to other members in discovery.
                </p>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="grid gap-1.5 text-xs font-semibold text-muted">
                    <span>Niche</span>
                    <div className="relative">
                      <select
                        name="niche"
                        defaultValue={nicheKey}
                        className={selectClass}
                      >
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
                  </label>

                  <label className="grid gap-1.5 text-xs font-semibold text-muted">
                    <span>Language</span>
                    <div className="relative">
                      <select
                        name="language"
                        defaultValue={languageKey}
                        className={selectClass}
                      >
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
                  </label>
                </div>

                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-page px-4 py-3.5 transition-colors hover:border-ink/25">
                  <input
                    className="mt-0.5 size-4 flex-none rounded accent-[#16131E]"
                    type="checkbox"
                    name="is_public"
                    defaultChecked={data?.is_public}
                  />
                  <div>
                    <span className="block text-sm font-semibold text-ink">
                      Show my creator name in discovery
                    </span>
                    <span className="block text-xs text-muted">
                      Other creators will see your display name on posts you publish.
                    </span>
                  </div>
                </label>
              </div>

              <div className="flex items-center justify-end border-t border-line bg-page/60 px-5 py-3.5 sm:px-6">
                <SubmitButton className="!bg-[#16131E] !text-[#FBF8F3] hover:!bg-[#272235]">
                  Save profile
                </SubmitButton>
              </div>
            </form>

            {/* Right: Connected Accounts + Security */}
            <div className="grid gap-5">
              {/* Connected Accounts */}
              <div className="overflow-hidden rounded-2xl border border-line bg-paper shadow-xs">
                <div className="border-b border-line px-5 py-4 sm:px-6">
                  <h2 className="m-0 text-[1rem] font-semibold text-ink">Connected accounts</h2>
                  <p className="m-0 mt-0.5 text-xs text-muted">
                    Link your social accounts to list posts and unlock instant +2 coin rewards.
                  </p>
                </div>

                <div className="divide-y divide-line">
                  {/* Instagram (Live) */}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-page">
                        <PlatformIcon platform="instagram" size={22} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="m-0 text-sm font-semibold text-ink">Instagram</p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[0.66rem] font-semibold ${
                              igConnection.data ? "bg-mint text-success" : "bg-[#FF6A1A]/10 text-[#FF6A1A]"
                            }`}
                          >
                            {igConnection.data ? "Connected" : "Required"}
                          </span>
                        </div>
                        <p className="m-0 mt-0.5 truncate text-xs text-muted">
                          {igConnection.data
                            ? `${igUsername ? `@${igUsername} · ` : ""}ID ${igConnection.data.provider_user_id}`
                            : "Connect to sync posts & send real API likes"}
                        </p>
                      </div>
                    </div>

                    {igConnection.data ? (
                      <form action="/api/integrations/meta/instagram/disconnect" method="post">
                        <SubmitButton variant="secondary" busy="Disconnecting…">
                          Disconnect
                        </SubmitButton>
                      </form>
                    ) : (
                      <a
                        className="inline-flex h-[38px] items-center justify-center rounded-lg bg-[#16131E] px-4 text-xs font-semibold text-[#FBF8F3] no-underline transition-colors hover:bg-[#272235]"
                        href="/api/integrations/meta/instagram/connect"
                      >
                        Connect
                      </a>
                    )}
                  </div>

                  {/* YouTube (Live) */}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-page">
                        <PlatformIcon platform="youtube" size={20} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="m-0 text-sm font-semibold text-ink">YouTube</p>
                          {ytConnection.data && (
                            <span className="rounded-full bg-mint px-2 py-0.5 text-[0.66rem] font-semibold text-success">
                              Connected
                            </span>
                          )}
                        </div>
                        <p className="m-0 mt-0.5 truncate text-xs text-muted">
                          {ytConnection.data
                            ? `${ytUsername ? `@${ytUsername} · ` : ""}ID ${ytConnection.data.provider_user_id}`
                            : "Connect your channel to list & like videos and Shorts"}
                        </p>
                      </div>
                    </div>

                    {ytConnection.data ? (
                      <form action="/api/integrations/google/youtube/disconnect" method="post">
                        <SubmitButton variant="secondary" busy="Disconnecting…">
                          Disconnect
                        </SubmitButton>
                      </form>
                    ) : (
                      <a
                        className="inline-flex h-[38px] items-center justify-center rounded-lg bg-[#16131E] px-4 text-xs font-semibold text-[#FBF8F3] no-underline transition-colors hover:bg-[#272235]"
                        href="/api/integrations/google/youtube/connect"
                      >
                        Connect
                      </a>
                    )}
                  </div>

                  {/* Facebook (Live) */}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-page">
                        <PlatformIcon platform="facebook" size={20} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="m-0 text-sm font-semibold text-ink">Facebook</p>
                          {fbConnection.data && (
                            <span className="rounded-full bg-mint px-2 py-0.5 text-[0.66rem] font-semibold text-success">
                              Connected
                            </span>
                          )}
                        </div>
                        <p className="m-0 mt-0.5 truncate text-xs text-muted">
                          {fbConnection.data
                            ? `${fbUsername ? `${fbUsername} · ` : ""}Page ID ${fbConnection.data.provider_user_id}`
                            : "Connect your Facebook Page to link posts & engagement"}
                        </p>
                      </div>
                    </div>

                    {fbConnection.data ? (
                      <form action="/api/integrations/meta/facebook/disconnect" method="post">
                        <SubmitButton variant="secondary" busy="Disconnecting…">
                          Disconnect
                        </SubmitButton>
                      </form>
                    ) : (
                      <a
                        className="inline-flex h-[38px] items-center justify-center rounded-lg bg-[#16131E] px-4 text-xs font-semibold text-[#FBF8F3] no-underline transition-colors hover:bg-[#272235]"
                        href="/api/integrations/meta/facebook/connect"
                      >
                        Connect
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {/* Password & Security */}
              <form
                action={updatePassword}
                className="overflow-hidden rounded-2xl border border-line bg-paper shadow-xs"
              >
                <input type="hidden" name="return_to" value="/profile" />
                <div className="border-b border-line px-5 py-4 sm:px-6">
                  <h2 className="m-0 text-[1rem] font-semibold text-ink">Password &amp; security</h2>
                  <p className="m-0 mt-0.5 text-xs text-muted">
                    Update your password to sign in with either email + password or a magic link.
                  </p>
                </div>

                <div className="grid gap-3.5 p-5 sm:px-6">
                  <label className="grid gap-1.5 text-xs font-semibold text-muted" htmlFor="profile-new-password">
                    <span>New password</span>
                    <PasswordInput
                      id="profile-new-password"
                      name="password"
                      autoComplete="new-password"
                      placeholder="At least 8 characters"
                    />
                  </label>
                  <label className="grid gap-1.5 text-xs font-semibold text-muted" htmlFor="profile-confirm-password">
                    <span>Confirm new password</span>
                    <PasswordInput
                      id="profile-confirm-password"
                      name="confirm_password"
                      autoComplete="new-password"
                      placeholder="Re-enter new password"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-end border-t border-line bg-page/60 px-5 py-3.5 sm:px-6">
                  <SubmitButton variant="secondary" busy="Updating password…">
                    Update password
                  </SubmitButton>
                </div>
              </form>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
