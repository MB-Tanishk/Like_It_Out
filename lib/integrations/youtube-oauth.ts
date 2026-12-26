import { createHash, randomBytes } from "node:crypto";
import { getAppOrigin } from "@/lib/supabase/config";

export const YOUTUBE_STATE_TTL_MS = 10 * 60 * 1000;
export const YOUTUBE_SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/youtube.force-ssl",
];

export type YouTubeOAuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

export type YouTubeChannelProfile = {
  channelId: string;
  username: string | null;
  accountType: string;
};

export function getYouTubeOAuthConfig(requestUrl?: string): YouTubeOAuthConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  const origin = getAppOrigin()?.origin ?? (requestUrl ? new URL(requestUrl).origin : null);
  if (!origin) return null;

  return {
    clientId,
    clientSecret,
    redirectUri: new URL("/api/integrations/google/youtube/callback", origin).href,
  };
}

export function generateYouTubeOAuthState() {
  return randomBytes(32).toString("base64url");
}

export function hashYouTubeOAuthState(state: string) {
  return createHash("sha256").update(state).digest("hex");
}

export function buildYouTubeAuthorizeUrl(config: YouTubeOAuthConfig, state: string) {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", YOUTUBE_SCOPES.join(" "));
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", state);
  return url.href;
}

/**
 * Exchanges an OAuth authorization code for a Google access token on the server.
 * Never logs or returns raw tokens beyond immediate channel lookup and server storage.
 */
export async function exchangeYouTubeCode(
  config: YouTubeOAuthConfig,
  code: string,
): Promise<{ ok: true; accessToken: string } | { ok: false; error: string }> {
  try {
    const body = new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
    });

    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
    });
    if (!response.ok) return { ok: false, error: "token_exchange_failed" };

    const data = (await response.json()) as { access_token?: unknown };
    const accessToken = typeof data.access_token === "string" ? data.access_token.trim() : "";
    if (!accessToken) return { ok: false, error: "invalid_token_response" };

    return { ok: true, accessToken };
  } catch {
    return { ok: false, error: "token_exchange_network_error" };
  }
}

export async function fetchYouTubeChannel(accessToken: string): Promise<YouTubeChannelProfile | null> {
  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/channels");
    url.searchParams.set("part", "snippet");
    url.searchParams.set("mine", "true");

    const response = await fetch(url.href, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (!response.ok) return null;

    const data = (await response.json()) as {
      items?: Array<{
        id?: unknown;
        snippet?: { title?: unknown; customUrl?: unknown };
      }>;
    };
    const channel = data.items?.[0];
    const channelId = typeof channel?.id === "string" ? channel.id.trim() : "";
    if (!channelId) return null;

    const customUrl = typeof channel?.snippet?.customUrl === "string" ? channel.snippet.customUrl.trim() : "";
    const title = typeof channel?.snippet?.title === "string" ? channel.snippet.title.trim() : "";
    const username = (customUrl ? customUrl.replace(/^@/, "") : title) || null;

    return { channelId, username, accountType: "CHANNEL" };
  } catch {
    return null;
  }
}

/**
 * Batch-fetches YouTube channel logo URLs (up to 50 IDs per 1-unit API call).
 * Returns an empty map on error or expired tokens.
 */
export async function fetchYouTubeChannelAvatars(
  accessToken: string,
  channelIds: string[],
): Promise<Map<string, string>> {
  const avatars = new Map<string, string>();
  const uniqueIds = [...new Set(channelIds.map((id) => id.trim()).filter(Boolean))].slice(0, 50);
  if (!accessToken || uniqueIds.length === 0) return avatars;

  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/channels");
    url.searchParams.set("part", "snippet");
    url.searchParams.set("id", uniqueIds.join(","));
    url.searchParams.set("maxResults", String(uniqueIds.length));

    const response = await fetch(url.href, {
      headers: { Authorization: `Bearer ${accessToken}` },
      next: { revalidate: 3600 },
    });
    if (!response.ok) return avatars;

    const data = (await response.json()) as {
      items?: Array<{
        id?: unknown;
        snippet?: {
          thumbnails?: {
            default?: { url?: unknown };
            medium?: { url?: unknown };
            high?: { url?: unknown };
          };
        };
      }>;
    };

    for (const item of data.items ?? []) {
      const id = typeof item.id === "string" ? item.id.trim() : "";
      const thumb =
        item.snippet?.thumbnails?.medium?.url ??
        item.snippet?.thumbnails?.default?.url ??
        item.snippet?.thumbnails?.high?.url;
      if (id && typeof thumb === "string" && thumb.startsWith("https://")) {
        avatars.set(id, thumb);
      }
    }
  } catch {
    return avatars;
  }

  return avatars;
}

export type YouTubeVideoItem = {
  id: string;
  title: string;
  permalink: string;
  thumbnailUrl: string | null;
  isShort: boolean;
  publishedAt: string | null;
};

export type YouTubeVideosResult = {
  items: YouTubeVideoItem[];
  tokenExpired: boolean;
};

function parseIsoDurationSeconds(duration: string): number {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(duration);
  if (!match) return 0;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  return hours * 3600 + minutes * 60 + seconds;
}

/**
 * Fetches recent videos and Shorts from the connected YouTube channel using
 * the uploads playlist (low quota: ~3 units total). Never logs access tokens.
 */
export async function fetchYouTubeVideos(
  accessToken: string,
  channelId: string,
  limit = 24,
): Promise<YouTubeVideosResult> {
  try {
    const channelUrl = new URL("https://www.googleapis.com/youtube/v3/channels");
    channelUrl.searchParams.set("part", "contentDetails");
    channelUrl.searchParams.set("id", channelId);
    const channelRes = await fetch(channelUrl.href, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (!channelRes.ok) {
      return { items: [], tokenExpired: channelRes.status === 401 };
    }
    const channelData = (await channelRes.json()) as {
      items?: Array<{ contentDetails?: { relatedPlaylists?: { uploads?: string } } }>;
    };
    const uploadsId = channelData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
    if (!uploadsId) return { items: [], tokenExpired: false };

    const playlistUrl = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
    playlistUrl.searchParams.set("part", "snippet,contentDetails");
    playlistUrl.searchParams.set("playlistId", uploadsId);
    playlistUrl.searchParams.set("maxResults", String(Math.min(limit, 50)));
    const playlistRes = await fetch(playlistUrl.href, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (!playlistRes.ok) {
      return { items: [], tokenExpired: playlistRes.status === 401 };
    }
    const playlistData = (await playlistRes.json()) as {
      items?: Array<{
        snippet?: {
          title?: string;
          publishedAt?: string;
          thumbnails?: {
            maxres?: { url?: string };
            high?: { url?: string };
            medium?: { url?: string };
            default?: { url?: string };
          };
        };
        contentDetails?: { videoId?: string };
      }>;
    };

    const rawItems = (playlistData.items ?? []).filter(
      (item) => typeof item.contentDetails?.videoId === "string" && item.contentDetails.videoId.trim(),
    );
    const videoIds = rawItems.map((item) => item.contentDetails!.videoId!.trim());
    if (videoIds.length === 0) return { items: [], tokenExpired: false };

    const durations = new Map<string, number>();
    const videosUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
    videosUrl.searchParams.set("part", "contentDetails");
    videosUrl.searchParams.set("id", videoIds.join(","));
    const videosRes = await fetch(videosUrl.href, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (videosRes.ok) {
      const videosData = (await videosRes.json()) as {
        items?: Array<{ id?: string; contentDetails?: { duration?: string } }>;
      };
      for (const v of videosData.items ?? []) {
        if (v.id && v.contentDetails?.duration) {
          durations.set(v.id, parseIsoDurationSeconds(v.contentDetails.duration));
        }
      }
    }

    const items: YouTubeVideoItem[] = rawItems.map((item) => {
      const id = item.contentDetails!.videoId!.trim();
      const title = (item.snippet?.title?.trim() || "YouTube video").slice(0, 120);
      const thumbs = item.snippet?.thumbnails;
      const thumbnailUrl =
        thumbs?.high?.url || thumbs?.medium?.url || thumbs?.maxres?.url || thumbs?.default?.url || null;
      const seconds = durations.get(id) ?? 0;
      const isShort = seconds > 0 && seconds <= 60;
      const permalink = `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
      return {
        id,
        title,
        permalink,
        thumbnailUrl,
        isShort,
        publishedAt: item.snippet?.publishedAt ?? null,
      };
    });

    return { items, tokenExpired: false };
  } catch {
    return { items: [], tokenExpired: false };
  }
}

export type YouTubeActionResult =
  | { ok: true }
  | { ok: false; error: string; tokenExpired?: boolean; missingPermission?: boolean; alreadyDone?: boolean };

function classifyYouTubeError(status: number, body: unknown): YouTubeActionResult {
  const err = (body as { error?: { code?: number; message?: string; errors?: Array<{ reason?: string }> } } | null)?.error;
  const code = err?.code ?? status;
  const msg = err?.message ?? "youtube_api_error";
  const reason = err?.errors?.[0]?.reason ?? "";

  if (status === 401 || code === 401) {
    return { ok: false, error: msg, tokenExpired: true };
  }
  if (reason === "subscriptionDuplicate") {
    return { ok: false, error: "Already subscribed", alreadyDone: true };
  }
  if (
    status === 403 ||
    code === 403 ||
    /insufficient|permission|scope|forbidden/i.test(`${msg} ${reason}`)
  ) {
    return { ok: false, error: msg, missingPermission: true };
  }
  return { ok: false, error: msg };
}

/**
 * Rates (likes) a YouTube video or Short via official YouTube Data API v3.
 * Requires https://www.googleapis.com/auth/youtube.force-ssl scope.
 */
export async function publishYouTubeLike(accessToken: string, videoId: string): Promise<YouTubeActionResult> {
  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/videos/rate");
    url.searchParams.set("id", videoId);
    url.searchParams.set("rating", "like");

    const res = await fetch(url.href, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (res.status === 204 || res.ok) return { ok: true };
    const body = await res.json().catch(() => null);
    return classifyYouTubeError(res.status, body);
  } catch {
    return { ok: false, error: "network_error" };
  }
}

/**
 * Posts a top-level comment on a YouTube video or Short via YouTube Data API v3.
 * Requires https://www.googleapis.com/auth/youtube.force-ssl scope.
 */
export async function publishYouTubeComment(
  accessToken: string,
  videoId: string,
  text: string,
): Promise<YouTubeActionResult> {
  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/commentThreads");
    url.searchParams.set("part", "snippet");

    const res = await fetch(url.href, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        snippet: {
          videoId,
          topLevelComment: {
            snippet: { textOriginal: text },
          },
        },
      }),
      cache: "no-store",
    });
    if (res.ok) return { ok: true };
    const body = await res.json().catch(() => null);
    return classifyYouTubeError(res.status, body);
  } catch {
    return { ok: false, error: "network_error" };
  }
}

/**
 * Resolves the owning YouTube channelId for a given videoId.
 */
export async function fetchYouTubeVideoChannelId(accessToken: string, videoId: string): Promise<string | null> {
  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/videos");
    url.searchParams.set("part", "snippet");
    url.searchParams.set("id", videoId);

    const res = await fetch(url.href, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { items?: Array<{ snippet?: { channelId?: string } }> };
    const channelId = data.items?.[0]?.snippet?.channelId?.trim();
    return channelId || null;
  } catch {
    return null;
  }
}

/**
 * Subscribes the authenticated user to a YouTube channel via YouTube Data API v3.
 * Requires https://www.googleapis.com/auth/youtube.force-ssl scope.
 */
export async function publishYouTubeSubscribe(
  accessToken: string,
  channelId: string,
): Promise<YouTubeActionResult> {
  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/subscriptions");
    url.searchParams.set("part", "snippet");

    const res = await fetch(url.href, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        snippet: {
          resourceId: {
            kind: "youtube#channel",
            channelId,
          },
        },
      }),
      cache: "no-store",
    });
    if (res.ok) return { ok: true };
    const body = await res.json().catch(() => null);
    return classifyYouTubeError(res.status, body);
  } catch {
    return { ok: false, error: "network_error" };
  }
}
