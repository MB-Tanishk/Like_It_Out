import { NextResponse } from "next/server";
import { getAppOrigin } from "@/lib/supabase/config";
import { createSupabaseClient } from "@/lib/supabase/server";

function redirectToProfile(request: Request, status: string) {
  const origin = getAppOrigin()?.origin ?? new URL(request.url).origin;
  const target = new URL("/profile", origin);
  target.searchParams.set("instagram", status);
  return NextResponse.redirect(target, { status: 302 });
}

export async function POST(request: Request) {
  const client = await createSupabaseClient();
  if (!client) return redirectToProfile(request, "unconfigured");

  const { data: userData } = await client.auth.getUser();
  if (!userData.user) {
    const origin = getAppOrigin()?.origin ?? new URL(request.url).origin;
    return NextResponse.redirect(new URL("/sign-in", origin), { status: 302 });
  }

  const { error } = await client
    .from("social_connections")
    .delete()
    .eq("user_id", userData.user.id)
    .eq("provider", "instagram");

  return redirectToProfile(request, error ? "failed" : "disconnected");
}
