import { createHash, randomBytes } from "node:crypto";
import { getAppOrigin } from "@/lib/supabase/config";

export const INSTAGRAM_OAUTH_SCOPE = "instagram_basic,pages_show_list";
export const INSTAGRAM_STATE_TTL_MS = 10 * 60 * 1000;
const GRAPH_VERSION = "v22.0";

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
  const clientId = (process.env.META_APP_ID ?? process.env.INSTAGRAM_APP_ID)?.trim();
  const clientSecret = (process.env.META_APP_SECRET ?? process.env.INSTAGRAM_APP_SECRET)?.trim();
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
  const url = new URL(`https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", INSTAGRAM_OAUTH_SCOPE);
  url.searchParams.set("state", state);
  return url.href;
}

/**
 * Exchanges an authorization code for a Meta user access token on the server.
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

export async function fetchInstagramProfile(
  accessToken: string,
  fallbackUserId: string,
): Promise<InstagramProfile> {
  try {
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

    const meUrl = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/me`);
    meUrl.searchParams.set("fields", "id,name");
    meUrl.searchParams.set("access_token", accessToken);
    const meRes = await fetch(meUrl.href, { cache: "no-store" });
    if (meRes.ok) {
      const me = (await meRes.json()) as { id?: unknown; name?: unknown };
      const id = typeof me.id === "string" || typeof me.id === "number" ? String(me.id).trim() : fallbackUserId;
      const name = typeof me.name === "string" && me.name.trim() ? me.name.trim() : null;
      return { userId: id, username: name, accountType: "META" };
    }
  } catch {
    // Fall through to fallback ID below.
  }
  return { userId: fallbackUserId, username: null, accountType: null };
}
