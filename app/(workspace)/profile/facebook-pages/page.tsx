import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PlatformIcon } from "@/app/platform-icon";
import { SubmitButton } from "@/app/submit-button";
import { ui } from "@/app/ui";
import { fetchFacebookPages } from "@/lib/integrations/facebook-oauth";
import { requireMember } from "@/lib/identity/require-member";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Choose Facebook Page" };

const FB_SELECT_COOKIE = "lio_fb_select";

async function selectFacebookPage(form: FormData) {
  "use server";
  const { memberId } = await requireMember();
  const selectedPageId = String(form.get("page_id") ?? "").trim();
  const cookieStore = await cookies();
  const userToken = cookieStore.get(FB_SELECT_COOKIE)?.value?.trim();
  const admin = createSupabaseAdminClient();

  if (!selectedPageId || !userToken || !admin) {
    cookieStore.delete({ name: FB_SELECT_COOKIE, path: "/profile/facebook-pages" });
    redirect("/profile?facebook=expired");
  }

  const pages = await fetchFacebookPages(userToken);
  const page = pages.find((p) => p.pageId === selectedPageId);
  if (!page) {
    cookieStore.delete({ name: FB_SELECT_COOKIE, path: "/profile/facebook-pages" });
    redirect("/profile?facebook=invalid");
  }

  const { data: existingOwner } = await admin
    .from("social_connections")
    .select("user_id")
    .eq("provider", "facebook")
    .eq("provider_user_id", page.pageId)
    .maybeSingle();

  if (existingOwner && existingOwner.user_id !== memberId) {
    cookieStore.delete({ name: FB_SELECT_COOKIE, path: "/profile/facebook-pages" });
    redirect("/profile?facebook=duplicate");
  }

  const nowIso = new Date().toISOString();
  const { error: upsertError } = await admin.from("social_connections").upsert(
    {
      user_id: memberId,
      provider: "facebook",
      provider_user_id: page.pageId,
      provider_username: page.username,
      account_type: page.category ?? "PAGE",
      updated_at: nowIso,
    },
    { onConflict: "user_id,provider" },
  );

  if (upsertError) {
    cookieStore.delete({ name: FB_SELECT_COOKIE, path: "/profile/facebook-pages" });
    redirect(upsertError.code === "23505" ? "/profile?facebook=duplicate" : "/profile?facebook=failed");
  }

  await admin.from("social_connection_tokens").upsert(
    {
      user_id: memberId,
      provider: "facebook",
      access_token: page.pageAccessToken ?? userToken,
      updated_at: nowIso,
    },
    { onConflict: "user_id,provider" },
  );

  cookieStore.delete({ name: FB_SELECT_COOKIE, path: "/profile/facebook-pages" });
  redirect("/profile?facebook=connected");
}

export default async function ChooseFacebookPage() {
  await requireMember();
  const cookieStore = await cookies();
  const userToken = cookieStore.get(FB_SELECT_COOKIE)?.value?.trim();
  if (!userToken) redirect("/profile?facebook=expired");

  const pages = await fetchFacebookPages(userToken);
  if (pages.length === 0) redirect("/profile?facebook=no-page");

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <div className={ui.pageHeading}>
        <div>
          <h1 className={ui.pageTitle}>Choose a Facebook Page</h1>
          <p className={ui.pageSubtitle}>
            Multiple Pages are linked to your Facebook account. Select which Page you want to connect.
          </p>
        </div>
        <Link href="/profile" className={ui.btnSecondary}>
          Cancel
        </Link>
      </div>

      <ul className="m-0 grid list-none gap-3 p-0">
        {pages.map((page) => (
          <li
            key={page.pageId}
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-paper p-4 shadow-xs"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-line bg-page">
                <PlatformIcon platform="facebook" size={22} />
              </div>
              <div className="min-w-0">
                <p className="m-0 truncate text-sm font-bold text-ink">{page.pageName}</p>
                <p className="m-0 mt-0.5 truncate text-xs text-muted">
                  {page.category ?? "Page"} · ID {page.pageId}
                </p>
              </div>
            </div>

            <form action={selectFacebookPage}>
              <input type="hidden" name="page_id" value={page.pageId} />
              <SubmitButton busy="Connecting…">Connect Page</SubmitButton>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
