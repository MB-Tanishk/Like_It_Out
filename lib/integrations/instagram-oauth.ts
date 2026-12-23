import { createHash, randomBytes } from "node:crypto";
import { getAppOrigin } from "@/lib/supabase/config";

export const INSTAGRAM_OAUTH_SCOPE = "instagram_business_basic";
export const INSTAGRAM_STATE_TTL_MS = 10 * 60 * 1000;

export type InstagramOAuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

export type InstagramProfile = {
  userId: string;
  username: string | null;
  accountType: string | null;
};

export function getInstagramOAuthConfig(requestUrl?: string): InstagramOAuthConfig | null {
  const clientId = (process.env.INSTAGRAM_APP_ID ?? process.env.META_APP_ID)?.trim();
  const clientSecret = (process.env.INSTAGRAM_APP_SECRET ?? process.env.META_APP_SECRET)?.trim();
  if (!clientId || !clientSecret) return null;

  const origin = getAppOrigin()?.origin ?? (requestUrl ? new URL(requestUrl).origin : null);
  if (!origin) return null;

  return {
    clientId,
    clientSecret,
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
  const url = new URL("https://www.instagram.com/oauth/authorize");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", INSTAGRAM_OAUTH_SCOPE);
  url.searchParams.set("state", state);
  return url.href;
}

/**
 * Exchanges an authorization code for a short-lived Instagram token on the server.
 * Never logs or returns the token beyond immediate profile lookup.
 */
export async function exchangeInstagramCode(
  config: InstagramOAuthConfig,
  code: string,
): Promise<{ ok: true; accessToken: string; userId: string } | { ok: false; error: string }> {
  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    grant_type: "authorization_code",
    redirect_uri: config.redirectUri,
    code,
  });

  try {
    const response = await fetch("https://api.instagram.com/oauth/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
    });
    if (!response.ok) return { ok: false, error: "token_exchange_failed" };

    const data = (await response.json()) as { access_token?: unknown; user_id?: unknown };
    const accessToken = typeof data.access_token === "string" ? data.access_token.trim() : "";
    const userId =
      typeof data.user_id === "string" || typeof data.user_id === "number"
        ? String(data.user_id).trim()
        : "";
    if (!accessToken || !userId) return { ok: false, error: "invalid_token_response" };

    return { ok: true, accessToken, userId };
  } catch {
    return { ok: false, error: "token_exchange_network_error" };
  }
}

export async function fetchInstagramProfile(
  accessToken: string,
  fallbackUserId: string,
): Promise<InstagramProfile> {
  try {
    const url = new URL("https://graph.instagram.com/v22.0/me");
    url.searchParams.set("fields", "user_id,username,account_type");
    url.searchParams.set("access_token", accessToken);

    const response = await fetch(url.href, { cache: "no-store" });
    if (!response.ok) {
      return { userId: fallbackUserId, username: null, accountType: null };
    }

    const data = (await response.json()) as {
      user_id?: unknown;
      id?: unknown;
      username?: unknown;
      account_type?: unknown;
    };
    const userId =
      typeof data.user_id === "string" || typeof data.user_id === "number"
        ? String(data.user_id).trim()
        : typeof data.id === "string" || typeof data.id === "number"
          ? String(data.id).trim()
          : fallbackUserId;
    const username = typeof data.username === "string" && data.username.trim() ? data.username.trim() : null;
    const accountType =
      typeof data.account_type === "string" && data.account_type.trim() ? data.account_type.trim() : null;

    return { userId, username, accountType };
  } catch {
    return { userId: fallbackUserId, username: null, accountType: null };
  }
}
