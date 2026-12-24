import { jsonResponse } from "@/lib/http/member-api";
import { readMetaSignedRequest } from "@/lib/integrations/meta-signed-request";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const result = await readMetaSignedRequest(request);
  if (!result.ok) {
    return jsonResponse({ error: result.error }, result.status);
  }

  const admin = createSupabaseAdminClient();
  if (admin) {
    await admin
      .from("social_connections")
      .delete()
      .eq("provider", "instagram")
      .eq("provider_user_id", result.payload.userId);
  }

  return jsonResponse({ ok: true });
}
