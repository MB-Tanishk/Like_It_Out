import { createHash, randomBytes } from "node:crypto";
import { getAppOrigin } from "@/lib/supabase/config";

export const FACEBOOK_STATE_TTL_MS = 10 * 60 * 1000;
const GRAPH_VERSION = "v22.0";

export const FACEBOOK_SCOPES = [
  "public_profile",
  "pages_show_list",
  "pages_read_engagement",
];

export type FacebookOAuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

export type FacebookPageProfile = {
  pageId: string;
  pageName: string;
  username: string | null;
  category: string | null;
  pageAccessToken: string | null;
};

export function getFacebookOAuthConfig(requestUrl?: string): FacebookOAuthConfig | null {
  const clientId = (process.env.META_APP_ID ?? process.env.FACEBOOK_APP_ID)?.trim();
  const clientSecret = (process.env.META_APP_SECRET ?? process.env.FACEBOOK_APP_SECRET)?.trim();
  if (!clientId || !clientSecret) return null;

  const origin = getAppOrigin()?.origin ?? (requestUrl ? new URL(requestUrl).origin : null);
  if (!origin) return null;

  return {
    clientId,
    clientSecret,
    redirectUri: new URL("/api/integrations/meta/facebook/callback", origin).href,
  };
}

export function generateFacebookOAuthState() {
  return randomBytes(32).toString("base64url");
}

export function hashFacebookOAuthState(state: string) {
  return createHash("sha256").update(state).digest("hex");
}

export function buildFacebookAuthorizeUrl(config: FacebookOAuthConfig, state: string) {
  const url = new URL(`https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", FACEBOOK_SCOPES.join(","));
  url.searchParams.set("state", state);
  return url.href;
}

/**
 * Exchanges an OAuth authorization code for a Facebook user access token.
 * Upgrades to a long-lived token when supported. Never logs raw tokens.
 */
export async function exchangeFacebookCode(
  config: FacebookOAuthConfig,
  code: string,
): Promise<{ ok: true; accessToken: string } | { ok: false; error: string }> {
  try {
    const tokenUrl = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token`);
    tokenUrl.searchParams.set("client_id", config.clientId);
    tokenUrl.searchParams.set("client_secret", config.clientSecret);
    tokenUrl.searchParams.set("redirect_uri", config.redirectUri);
    tokenUrl.searchParams.set("code", code);

    const response = await fetch(tokenUrl.href, { cache: "no-store" });
    if (!response.ok) return { ok: false, error: "token_exchange_failed" };

    const data = (await response.json()) as { access_token?: unknown };
    const shortToken = typeof data.access_token === "string" ? data.access_token.trim() : "";
    if (!shortToken) return { ok: false, error: "invalid_token_response" };

    try {
      const longUrl = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token`);
      longUrl.searchParams.set("grant_type", "fb_exchange_token");
      longUrl.searchParams.set("client_id", config.clientId);
      longUrl.searchParams.set("client_secret", config.clientSecret);
      longUrl.searchParams.set("fb_exchange_token", shortToken);

      const longRes = await fetch(longUrl.href, { cache: "no-store" });
      if (longRes.ok) {
        const longData = (await longRes.json()) as { access_token?: unknown };
        const longToken = typeof longData.access_token === "string" ? longData.access_token.trim() : "";
        if (longToken) return { ok: true, accessToken: longToken };
      }
    } catch {
      // Fall back to short-lived token if exchange fails.
    }

    return { ok: true, accessToken: shortToken };
  } catch {
    return { ok: false, error: "token_exchange_network_error" };
  }
}

/**
 * Fetches all Facebook Pages the user granted access to (up to 25).
 */
export async function fetchFacebookPages(
  userAccessToken: string,
): Promise<FacebookPageProfile[]> {
  try {
    const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/me/accounts`);
    url.searchParams.set("fields", "id,name,username,category,access_token");
    url.searchParams.set("limit", "25");

    const response = await fetch(url.href, {
      headers: { Authorization: `Bearer ${userAccessToken}` },
      cache: "no-store",
    });
    if (!response.ok) return [];

    const data = (await response.json()) as {
      data?: Array<{
        id?: unknown;
        name?: unknown;
        username?: unknown;
        category?: unknown;
        access_token?: unknown;
      }>;
    };

    const pages: FacebookPageProfile[] = [];
    for (const page of data.data ?? []) {
      const pageId = typeof page?.id === "string" ? page.id.trim() : "";
      if (!pageId) continue;

      const pageName = typeof page?.name === "string" ? page.name.trim() : "Facebook Page";
      const username =
        typeof page?.username === "string" && page.username.trim()
          ? page.username.trim().replace(/^@/, "")
          : pageName;
      const category =
        typeof page?.category === "string" && page.category.trim()
          ? page.category.trim()
          : "PAGE";
      const pageAccessToken =
        typeof page?.access_token === "string" && page.access_token.trim()
          ? page.access_token.trim()
          : null;

      pages.push({ pageId, pageName, username, category, pageAccessToken });
    }

    return pages;
  } catch {
    return [];
  }
}

/**
 * Fetches the first Facebook Page the user granted access to.
 * Returns null when the user has not linked or selected a Facebook Page.
 */
export async function fetchFacebookPageProfile(
  userAccessToken: string,
): Promise<FacebookPageProfile | null> {
  const pages = await fetchFacebookPages(userAccessToken);
  return pages[0] ?? null;
}

export type FacebookPostItem = {
  id: string;
  title: string;
  permalink: string;
  imageUrl: string | null;
  createdTime: string | null;
};

export type FacebookPostsResult = {
  items: FacebookPostItem[];
  tokenExpired: boolean;
  missingPermission: boolean;
};

/**
 * Fetches recent published posts from a connected Facebook Page.
 * Requires `pages_read_engagement` on the Meta app to return feed posts.
 */
export async function fetchFacebookPagePosts(
  pageAccessToken: string,
  pageId: string,
  limit = 24,
): Promise<FacebookPostsResult> {
  try {
    const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/posts`);
    url.searchParams.set("fields", "id,message,story,permalink_url,full_picture,created_time");
    url.searchParams.set("limit", String(limit));

    const response = await fetch(url.href, {
      headers: { Authorization: `Bearer ${pageAccessToken}` },
      cache: "no-store",
    });

    if (!response.ok) {
      const errBody = (await response.json().catch(() => ({}))) as {
        error?: { code?: number };
      };
      const code = errBody.error?.code;
      return {
        items: [],
        tokenExpired: code === 190,
        missingPermission: code === 10 || code === 200 || response.status === 403,
      };
    }

    const data = (await response.json()) as {
      data?: Array<{
        id?: unknown;
        message?: unknown;
        story?: unknown;
        permalink_url?: unknown;
        full_picture?: unknown;
        created_time?: unknown;
      }>;
    };

    const items: FacebookPostItem[] = [];
    for (const post of data.data ?? []) {
      const id = typeof post.id === "string" ? post.id.trim() : "";
      const permalink = typeof post.permalink_url === "string" ? post.permalink_url.trim() : "";
      if (!id || !permalink || !permalink.startsWith("https://")) continue;

      const message = typeof post.message === "string" ? post.message.trim() : "";
      const story = typeof post.story === "string" ? post.story.trim() : "";
      const title = (message || story || "Facebook post").slice(0, 120);
      const imageUrl =
        typeof post.full_picture === "string" && post.full_picture.startsWith("https://")
          ? post.full_picture
          : null;
      const createdTime = typeof post.created_time === "string" ? post.created_time : null;

      items.push({ id, title, permalink, imageUrl, createdTime });
    }

    return { items, tokenExpired: false, missingPermission: false };
  } catch {
    return { items: [], tokenExpired: false, missingPermission: false };
  }
}
