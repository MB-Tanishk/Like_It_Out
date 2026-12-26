import { createHash, randomBytes } from "node:crypto";
import { getAppOrigin } from "@/lib/supabase/config";

export const DEFAULT_UNIFIED_LOGIN_CONFIG_ID = "29431017949882719";
export const INSTAGRAM_STATE_TTL_MS = 10 * 60 * 1000;
const GRAPH_VERSION = "v22.0";

export type InstagramOAuthConfig = {
  clientId: string;
  clientSecret: string;
  configId: string;
  redirectUri: string;
};

export type InstagramProfile = {
  userId: string;
  username: string | null;
  accountType: string | null;
};

export function getInstagramOAuthConfig(requestUrl?: string): InstagramOAuthConfig | null {
  const clientId = (process.env.META_APP_ID ?? process.env.INSTAGRAM_APP_ID)?.trim();
  const clientSecret = (process.env.META_APP_SECRET ?? process.env.INSTAGRAM_APP_SECRET)?.trim();
  if (!clientId || !clientSecret) return null;

  const configId = process.env.META_UNIFIED_LOGIN_CONFIG_ID?.trim() || DEFAULT_UNIFIED_LOGIN_CONFIG_ID;
  const origin = getAppOrigin()?.origin ?? (requestUrl ? new URL(requestUrl).origin : null);
  if (!origin) return null;

  return {
    clientId,
    clientSecret,
    configId,
    redirectUri: new URL("/api/integrations/meta/instagram/callback", origin).href,
  };
}

export function generateOAuthState() {
  return randomBytes(32).toString("base64url");
}

export function hashOAuthState(state: string) {
  return createHash("sha256").update(state).digest("hex");
}

export function buildInstagramAuthorizeUrl(config: InstagramOAuthConfig, state: string) {
  const url = new URL("https://www.facebook.com/dialog/oauth");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("config_id", config.configId);
  url.searchParams.set("override_default_response_type", "true");
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  return url.href;
}

/**
 * Exchanges an authorization code for a Meta user/system access token on the server.
 * Never logs or returns the token beyond immediate profile lookup.
 */
export async function exchangeInstagramCode(
  config: InstagramOAuthConfig,
  code: string,
): Promise<{ ok: true; accessToken: string; userId: string } | { ok: false; error: string }> {
  const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token`);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("client_secret", config.clientSecret);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("code", code);

  try {
    const response = await fetch(url.href, { cache: "no-store" });
    if (!response.ok) return { ok: false, error: "token_exchange_failed" };

    const data = (await response.json()) as { access_token?: unknown };
    const accessToken = typeof data.access_token === "string" ? data.access_token.trim() : "";
    if (!accessToken) return { ok: false, error: "invalid_token_response" };

    return { ok: true, accessToken, userId: "" };
  } catch {
    return { ok: false, error: "token_exchange_network_error" };
  }
}

async function fetchInstagramNode(accessToken: string, igId: string): Promise<InstagramProfile | null> {
  try {
    const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(igId)}`);
    url.searchParams.set("fields", "id,username");
    url.searchParams.set("access_token", accessToken);
    const res = await fetch(url.href, { cache: "no-store" });
    if (!res.ok) return { userId: igId, username: null, accountType: "INSTAGRAM" };

    const data = (await res.json()) as { id?: unknown; username?: unknown };
    const userId =
      typeof data.id === "string" || typeof data.id === "number" ? String(data.id).trim() : igId;
    const username = typeof data.username === "string" && data.username.trim() ? data.username.trim() : null;
    return { userId, username, accountType: "INSTAGRAM" };
  } catch {
    return { userId: igId, username: null, accountType: "INSTAGRAM" };
  }
}

export async function fetchInstagramProfile(
  accessToken: string,
  config?: InstagramOAuthConfig,
): Promise<InstagramProfile | null> {
  try {
    // 1. Unified Login: resolve directly assigned Instagram accounts (no Facebook Page required).
    const assignedUrl = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/me/assigned_instagram_accounts`);
    assignedUrl.searchParams.set("fields", "id,username");
    assignedUrl.searchParams.set("access_token", accessToken);
    const assignedRes = await fetch(assignedUrl.href, { cache: "no-store" });
    if (assignedRes.ok) {
      const assigned = (await assignedRes.json()) as { data?: Array<{ id?: unknown; username?: unknown }> };
      const first = assigned.data?.find((item) => item.id);
      if (first?.id) {
        return {
          userId: String(first.id).trim(),
          username: typeof first.username === "string" && first.username.trim() ? first.username.trim() : null,
          accountType: "INSTAGRAM",
        };
      }
    }

    // 2. Fallback: resolve Instagram Business/Creator account linked via Facebook Page.
    const accountsUrl = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/me/accounts`);
    accountsUrl.searchParams.set("fields", "id,name,instagram_business_account{id,username}");
    accountsUrl.searchParams.set("access_token", accessToken);
    const accountsRes = await fetch(accountsUrl.href, { cache: "no-store" });
    if (accountsRes.ok) {
      const payload = (await accountsRes.json()) as {
        data?: Array<{
          instagram_business_account?: { id?: unknown; username?: unknown };
        }>;
      };
      const linked = payload.data?.find(
        (page) => page.instagram_business_account && page.instagram_business_account.id,
      )?.instagram_business_account;
      if (linked?.id) {
        return {
          userId: String(linked.id).trim(),
          username: typeof linked.username === "string" && linked.username.trim() ? linked.username.trim() : null,
          accountType: "BUSINESS",
        };
      }
    }

    // 3. Fallback: inspect granular_scopes from debug_token for Unified Login target Instagram IDs.
    if (config) {
      const debugUrl = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/debug_token`);
      debugUrl.searchParams.set("input_token", accessToken);
      debugUrl.searchParams.set("access_token", `${config.clientId}|${config.clientSecret}`);
      const debugRes = await fetch(debugUrl.href, { cache: "no-store" });
      if (debugRes.ok) {
        const debug = (await debugRes.json()) as {
          data?: { granular_scopes?: Array<{ scope?: string; target_ids?: string[] }> };
        };
        const targetId = debug.data?.granular_scopes?.find(
          (s) => s.scope?.startsWith("instagram_") && Array.isArray(s.target_ids) && s.target_ids.length > 0,
        )?.target_ids?.[0];
        if (targetId) {
          return fetchInstagramNode(accessToken, String(targetId).trim());
        }
      }
    }
  } catch {
    // Fall through to null — never save a Facebook user profile as Instagram.
  }
  return null;
}

export type InstagramMediaItem = {
  id: string;
  title: string;
  caption: string;
  permalink: string;
  mediaType: string;
  imageUrl: string | null;
  videoUrl: string | null;
  timestamp: string | null;
};

export type InstagramMediaResult = {
  items: InstagramMediaItem[];
  tokenExpired: boolean;
};

/**
 * Loads recent public posts/Reels from the member's linked Instagram account
 * on the server (always fresh, no-store). Never logs or returns access tokens.
 */
export async function fetchInstagramMedia(
  accessToken: string,
  igUserId: string,
  limit = 12,
): Promise<InstagramMediaResult> {
  try {
    const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(igUserId)}/media`);
    url.searchParams.set("fields", "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp");
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("access_token", accessToken);

    const res = await fetch(url.href, { cache: "no-store" });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => null)) as { error?: { code?: number } } | null;
      const tokenExpired = res.status === 401 || errBody?.error?.code === 190;
      return { items: [], tokenExpired };
    }

    const payload = (await res.json()) as {
      data?: Array<{
        id?: unknown;
        caption?: unknown;
        media_type?: unknown;
        media_url?: unknown;
        thumbnail_url?: unknown;
        permalink?: unknown;
        timestamp?: unknown;
      }>;
    };

    const items: InstagramMediaItem[] = [];
    for (const raw of payload.data ?? []) {
      const id = typeof raw.id === "string" ? raw.id.trim() : "";
      const permalink = typeof raw.permalink === "string" ? raw.permalink.trim() : "";
      if (!id || !permalink) continue;

      const caption = typeof raw.caption === "string" ? raw.caption.trim() : "";
      const firstLine = caption.split(/\r?\n/)[0]?.trim() ?? "";
      const title = (firstLine || "Instagram post").slice(0, 120);
      const mediaType = typeof raw.media_type === "string" ? raw.media_type : "IMAGE";
      const imageUrl =
        typeof raw.thumbnail_url === "string" && raw.thumbnail_url.trim()
          ? raw.thumbnail_url.trim()
          : typeof raw.media_url === "string" && raw.media_url.trim()
            ? raw.media_url.trim()
            : null;
      const videoUrl =
        mediaType === "VIDEO" && typeof raw.media_url === "string" && raw.media_url.trim()
          ? raw.media_url.trim()
          : null;
      const timestamp = typeof raw.timestamp === "string" ? raw.timestamp : null;

      items.push({ id, title, caption, permalink, mediaType, imageUrl, videoUrl, timestamp });
    }
    return { items, tokenExpired: false };
  } catch {
    return { items: [], tokenExpired: false };
  }
}

/**
 * Fetches a fresh signed video/media URL and thumbnail for a single Instagram
 * media object owned by a connected creator. Never logs access tokens.
 */
export async function fetchInstagramMediaUrl(
  accessToken: string,
  mediaId: string,
): Promise<{ mediaUrl: string | null; thumbnailUrl: string | null }> {
  try {
    const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(mediaId)}`);
    url.searchParams.set("fields", "media_url,thumbnail_url,media_type");
    url.searchParams.set("access_token", accessToken);

    const res = await fetch(url.href, { cache: "no-store" });
    if (!res.ok) return { mediaUrl: null, thumbnailUrl: null };

    const data = (await res.json()) as {
      media_url?: unknown;
      thumbnail_url?: unknown;
      media_type?: unknown;
    };
    const mediaUrl =
      data.media_type === "VIDEO" && typeof data.media_url === "string" && data.media_url.trim()
        ? data.media_url.trim()
        : null;
    const thumbnailUrl =
      typeof data.thumbnail_url === "string" && data.thumbnail_url.trim()
        ? data.thumbnail_url.trim()
        : null;
    return { mediaUrl, thumbnailUrl };
  } catch {
    return { mediaUrl: null, thumbnailUrl: null };
  }
}

export type InstagramLikeResult =
  | { ok: true }
  | { ok: false; error: string; tokenExpired?: boolean; missingPermission?: boolean };

/**
 * Publishes a user-triggered Like on an Instagram media object using the
 * official Meta Graph API (requires instagram_manage_engagement).
 * Never logs access tokens.
 */
export async function publishInstagramLike(
  accessToken: string,
  igUserId: string,
  mediaId: string,
): Promise<InstagramLikeResult> {
  try {
    const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(igUserId)}/likes`);
    const res = await fetch(url.href, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ media_id: mediaId }),
      cache: "no-store",
    });

    if (res.ok) {
      const data = (await res.json().catch(() => ({}))) as { success?: boolean };
      if (data.success !== false) return { ok: true };
    }

    const errBody = (await res.json().catch(() => null)) as {
      error?: { code?: number; message?: string };
    } | null;
    const code = errBody?.error?.code;
    const msg = errBody?.error?.message ?? "like_failed";
    if (res.status === 401 || code === 190) {
      return { ok: false, error: msg, tokenExpired: true };
    }
    if (
      code === 10 ||
      code === 200 ||
      code === 3 ||
      (code === 100 && errBody?.error && (errBody.error as { error_subcode?: number }).error_subcode === 33) ||
      /permission|capability|authorization/i.test(msg)
    ) {
      return { ok: false, error: msg, missingPermission: true };
    }
    return { ok: false, error: msg };
  } catch {
    return { ok: false, error: "network_error" };
  }
}
