import { requireMember } from "@/lib/identity/require-member";
import { fetchInstagramMedia, fetchInstagramMediaUrl } from "@/lib/integrations/instagram-oauth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

function extractReelCode(canonicalUrl: string): string | null {
  try {
    const parsed = new URL(canonicalUrl);
    if (!/(^|\.)instagram\.com$/i.test(parsed.hostname)) return null;
    const match = /^\/(reel|reels)\/([A-Za-z0-9_-]+)/i.exec(parsed.pathname);
    return match ? match[2] : null;
  } catch {
    return null;
  }
}

function isAllowedInstagramCdnUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    return /(^|\.)(fbcdn\.net|cdninstagram\.com)$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const { client } = await requireMember();
  const url = new URL(request.url);
  const campaignId = url.searchParams.get("id")?.trim() ?? "";

  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(campaignId)) {
    return new Response("Invalid video ID", { status: 400 });
  }

  const { data: campaign, error } = await client
    .from("campaigns")
    .select("id, owner_id, canonical_url, provider_media_id, platform, state")
    .eq("id", campaignId)
    .eq("state", "active")
    .eq("platform", "instagram")
    .maybeSingle();

  if (error || !campaign) {
    return new Response("Video not found", { status: 404 });
  }

  const reelCode = extractReelCode(campaign.canonical_url);
  if (!reelCode) {
    return new Response("Not a Reel", { status: 404 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return new Response("Video service unavailable", { status: 503 });
  }

  const [{ data: tok }, { data: conn }] = await Promise.all([
    admin
      .from("social_connection_tokens")
      .select("access_token")
      .eq("user_id", campaign.owner_id)
      .eq("provider", "instagram")
      .maybeSingle(),
    admin
      .from("social_connections")
      .select("provider_user_id")
      .eq("user_id", campaign.owner_id)
      .eq("provider", "instagram")
      .maybeSingle(),
  ]);

  if (!tok?.access_token) {
    return new Response("Creator token unavailable", { status: 404 });
  }

  let mediaUrl: string | null = null;
  if (campaign.provider_media_id && /^[0-9]{1,40}$/.test(campaign.provider_media_id)) {
    const resolved = await fetchInstagramMediaUrl(tok.access_token, campaign.provider_media_id);
    mediaUrl = resolved.mediaUrl;
  }

  if (!mediaUrl && conn?.provider_user_id) {
    const feed = await fetchInstagramMedia(tok.access_token, conn.provider_user_id, 50);
    const match = feed.items.find(
      (item) => item.mediaType === "VIDEO" && extractReelCode(item.permalink) === reelCode,
    );
    mediaUrl = match?.videoUrl ?? null;
  }

  if (!mediaUrl || !isAllowedInstagramCdnUrl(mediaUrl)) {
    return new Response("Video stream unavailable", { status: 404 });
  }

  const upstreamHeaders = new Headers();
  const range = request.headers.get("range");
  if (range) {
    upstreamHeaders.set("Range", range);
  }

  const upstream = await fetch(mediaUrl, {
    headers: upstreamHeaders,
    cache: "no-store",
  });

  if (!upstream.ok && upstream.status !== 206) {
    return new Response("Upstream video failed", { status: 502 });
  }

  const responseHeaders = new Headers();
  responseHeaders.set("Content-Type", upstream.headers.get("content-type") || "video/mp4");
  responseHeaders.set("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");
  responseHeaders.set("Cache-Control", "private, max-age=600");

  const contentLength = upstream.headers.get("content-length");
  if (contentLength) responseHeaders.set("Content-Length", contentLength);
  const contentRange = upstream.headers.get("content-range");
  if (contentRange) responseHeaders.set("Content-Range", contentRange);

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}
