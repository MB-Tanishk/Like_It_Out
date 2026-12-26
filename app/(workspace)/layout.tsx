import type { ReactNode } from "react";
import { createSupabaseClient } from "@/lib/supabase/server";
import { SidebarProfileMenu } from "./sidebar-profile-menu";
import { WorkspaceNav } from "./workspace-nav";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  let displayName = "Account";
  let subtitle: string | null = null;

  const client = await createSupabaseClient();
  if (client) {
    const { data: userData } = await client.auth.getUser();
    const user = userData.user;
    if (user) {
      const [{ data: profile }, { data: social }] = await Promise.all([
        client
          .from("creator_profiles")
          .select("display_name")
          .eq("user_id", user.id)
          .maybeSingle(),
        client
          .from("social_connections")
          .select("provider_username")
          .eq("user_id", user.id)
          .limit(1)
          .maybeSingle(),
      ]);

      const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
      const metaName =
        (typeof meta.full_name === "string" && meta.full_name.trim()) ||
        (typeof meta.name === "string" && meta.name.trim()) ||
        (typeof meta.display_name === "string" && meta.display_name.trim()) ||
        "";
      const emailPrefix = user.email ? user.email.split("@")[0] : "";
      const handle = social?.provider_username?.trim().replace(/^@/, "");

      displayName = profile?.display_name?.trim() || metaName || handle || emailPrefix || "Account";
      subtitle = handle ? `@${handle}` : (user.email ?? null);
    }
  }

  return (
    <div className="grid min-h-[calc(100dvh-61px)] w-full grid-cols-1 md:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="flex flex-col justify-between border-b border-line bg-paper px-3 py-3 md:sticky md:top-[61px] md:h-[calc(100dvh-61px)] md:border-r md:border-b-0 md:px-3 md:py-5">
        <WorkspaceNav />
        <div className="mt-4 hidden border-t border-line pt-3 md:block">
          <SidebarProfileMenu displayName={displayName} subtitle={subtitle} />
        </div>
      </aside>
      <div className="w-full min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
        {children}
      </div>
    </div>
  );
}
