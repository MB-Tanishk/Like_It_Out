import { redirect } from "next/navigation";
import { ChoiceField, StatusMessage } from "@/app/fields";
import { PasswordInput } from "@/app/password-input";
import { updatePassword } from "@/app/sign-in/actions";
import { SubmitButton } from "@/app/submit-button";
import { PlatformIcon } from "@/app/platform-icon";
import { ui } from "@/app/ui";
import { languages, niches } from "@/lib/campaigns/listings";
import { normalizePhoneNumber, profileValues, readUserMetadataProfile, saveCreatorProfile } from "@/lib/identity/profile";
import { requireMember } from "@/lib/identity/require-member";

export const dynamic = "force-dynamic";
export const metadata = { title: "Creator profile" };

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
  searchParams: Promise<{ status?: string; instagram?: string }>;
}) {
  const { client, memberId, userMetadata } = await requireMember();
  const { status, instagram } = await searchParams;
  const [{ data, error }, igConnection] = await Promise.all([
    client.from("creator_profiles").select("*").eq("user_id", memberId).maybeSingle(),
    client
      .from("social_connections")
      .select("provider_user_id, provider_username, account_type, connected_at")
      .eq("user_id", memberId)
      .eq("provider", "instagram")
      .maybeSingle(),
  ]);
  const metadataProfile = readUserMetadataProfile(authUser.data.user?.user_metadata);

  return (
    <section>
      <div className={ui.pageHeading}>
        <div>
          <h1 className={ui.pageTitle}>Creator profile</h1>
          <p className={ui.pageSubtitle}>Choose what other creators see in discovery.</p>
        </div>
      </div>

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
        <p className="text-error">Could not load your profile.</p>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <form action={saveProfile} className={`${ui.card} grid gap-4`}>
          <label className={ui.fieldLabel}>
            Display name
            <input
              className={ui.input}
              name="display_name"
              defaultValue={data?.display_name ?? metadataProfile.displayName}
              required
              maxLength={80}
            />
          </label>
          <label className={ui.fieldLabel}>
            Mobile number (private)
            <input
              className={ui.input}
              name="phone_number"
              type="tel"
              placeholder="+91 98765 43210"
              defaultValue={metadataProfile.phoneNumber}
              maxLength={20}
            />
            <span className="text-xs font-medium text-muted">
              Private on your account — never shown to other members in discovery.
            </span>
          </label>
          <ChoiceField name="niche" label="Niche" choices={niches} defaultValue={data?.niche ?? metadataProfile.niche} />
          <ChoiceField
            name="language"
            label="Language"
            choices={languages}
            defaultValue={data?.language ?? metadataProfile.language}
          />
          <label className="flex min-h-[42px] items-start gap-2.5 text-[0.92rem]">
            <input
              className="mt-1 size-[19px] flex-none accent-accent"
              type="checkbox"
              name="is_public"
              defaultChecked={data?.is_public}
            />
            <span>Show my creator name to other members in discovery</span>
          </label>
          <SubmitButton>Save profile</SubmitButton>
        </form>
        <div className="grid gap-6">
          <div className={`${ui.card} grid gap-4 bg-lavender/60`}>
        <div>
          <h2 className={ui.sectionTitle}>Connected accounts</h2>
          <p className="mt-1 mb-0 text-sm text-muted">
            Optionally link your professional Instagram account (Business or Creator) to verify your handle. Public post
            discovery works even without linking.
          </p>
        </div>
        {igConnection.data ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-sky/40 px-4 py-3">
            <div className="flex items-center gap-3">
              <PlatformIcon platform="instagram" size={24} />
              <div>
                <p className="m-0 text-sm font-semibold">
                  Instagram{igConnection.data.provider_username ? ` · @${igConnection.data.provider_username}` : ""}
                </p>
                <p className="m-0 mt-0.5 text-xs text-muted">
                  {igConnection.data.account_type ? `${igConnection.data.account_type} account` : "Connected"} · ID{" "}
                  {igConnection.data.provider_user_id}
                </p>
              </div>
            </div>
            <form action="/api/integrations/meta/instagram/disconnect" method="post">
              <SubmitButton variant="secondary" busy="Disconnecting…">
                Disconnect
              </SubmitButton>
            </form>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-sky/40 px-4 py-3">
            <div className="flex items-center gap-3">
              <PlatformIcon platform="instagram" size={24} />
              <div>
                <p className="m-0 text-sm font-semibold">Instagram</p>
                <p className="m-0 mt-0.5 text-xs text-muted">Not connected</p>
              </div>
            </div>
            <a className={ui.btnSecondary} href="/api/integrations/meta/instagram/connect">
              Connect Instagram
            </a>
          </div>
        )}
      </div>

      <div className={`${ui.card} grid gap-4`}>
        <div>
          <h2 className={ui.sectionTitle}>Password &amp; security</h2>
          <p className="mt-1 mb-0 text-sm text-muted">
            Set or change your account password so you can sign in with either your password or a magic link.
          </p>
        </div>
        <form action={updatePassword} className="grid gap-3.5">
          <input type="hidden" name="return_to" value="/profile" />
          <label className={ui.fieldLabel} htmlFor="profile-new-password">
            New password
            <PasswordInput
              id="profile-new-password"
              name="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
            />
          </label>
          <label className={ui.fieldLabel} htmlFor="profile-confirm-password">
            Confirm new password
            <PasswordInput
              id="profile-confirm-password"
              name="confirm_password"
              autoComplete="new-password"
              placeholder="Re-enter new password"
            />
          </label>
          <SubmitButton variant="secondary" busy="Updating password…">
            Update password
          </SubmitButton>
        </form>
      </div>
        </div>
      </div>
      )}
    </section>
  );
}
