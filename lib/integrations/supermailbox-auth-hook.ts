import { createHmac, timingSafeEqual } from "node:crypto";
import { getAppOrigin, getSupabaseConfig } from "@/lib/supabase/config";

type EmailData = {
  token?: string;
  token_hash?: string;
  redirect_to?: string;
  email_action_type?: string;
  site_url?: string;
};

type HookPayload = {
  user?: {
    id?: string;
    email?: string;
    user_metadata?: {
      display_name?: string;
      full_name?: string;
    };
  };
  email_data?: EmailData;
};

export type SupermailboxMode = "transactional" | "manual";

type HookConfig = {
  mode: SupermailboxMode;
  hookSecret: Buffer;
  supermailboxBaseUrl: string;
  supermailboxKey: string;
  authTemplateKey: string;
  magicLinkTemplateKey: string;
  recoveryTemplateKey: string;
  inviteTemplateKey: string;
  supabaseUrl: string;
  appOrigin: string;
};

const MAX_WEBHOOK_AGE_SECONDS = 300;
// Supabase gives HTTP hooks five seconds, including the time spent reaching this route.
const PROVIDER_TIMEOUT_MS = 4600;
const QUICK_RETRY_WINDOW_MS = 1000;
const RETRYABLE_PROVIDER_STATUSES = new Set([502, 503, 504]);

const copyByAction: Record<string, { heading: string; message: string; buttonText: string }> = {
  invite: {
    heading: "You're invited to Like It Out",
    message: "Open Like It Out and confirm your invitation to join the pilot.",
    buttonText: "Open your invitation",
  },
  magiclink: {
    heading: "Sign in to Like It Out",
    message: "Use the button below to finish signing in from the same browser you requested it.",
    buttonText: "Sign in to Like It Out",
  },
  signup: {
    heading: "Confirm your Like It Out account",
    message: "Verify your email address using the link below to activate your Like It Out account and claim your 100 welcome coins.",
    buttonText: "Confirm email",
  },
  recovery: {
    heading: "Reset your Like It Out password",
    message: "We received a request to reset your password. Use the link below to choose a new password for your Like It Out account.",
    buttonText: "Reset password",
  },
  email_change: {
    heading: "Confirm your email change",
    message: "Confirm this email update for your Like It Out account.",
    buttonText: "Confirm new email",
  },
};

function decodeWebhookSecret(rawSecret: string): Buffer | null {
  const trimmed = rawSecret.trim();
  const withoutVersion = trimmed.startsWith("v1,") ? trimmed.slice(3) : trimmed;
  const encoded = withoutVersion.startsWith("whsec_") ? withoutVersion.slice(6) : withoutVersion;
  if (!encoded) return null;
  const decoded = Buffer.from(encoded, "base64");
  return decoded.length > 0 ? decoded : null;
}

function trimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderAuthEmailHtml(params: {
  heading: string;
  message: string;
  buttonText: string;
  actionUrl: string;
  otp: string;
}) {
  const heading = escapeHtml(params.heading);
  const message = escapeHtml(params.message);
  const buttonText = escapeHtml(params.buttonText);
  const actionUrl = escapeHtml(params.actionUrl);
  const otp = params.otp ? escapeHtml(params.otp) : "";
  const year = String(new Date().getUTCFullYear());

  return [
    '<!doctype html><html lang="en"><body style="margin:0;padding:0;background-color:#f5f7fb;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;color:#172235;">',
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f5f7fb;padding:32px 16px;"><tr><td align="center">',
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#ffffff;border:1px solid #d4dce7;border-radius:16px;padding:36px 32px;">',
    `<tr><td style="font-size:26px;line-height:1.2;font-weight:800;letter-spacing:-0.02em;color:#172235;padding-bottom:14px;">${heading}</td></tr>`,
    `<tr><td style="font-size:15px;line-height:1.6;color:#4b5a6d;padding-bottom:22px;">${message}</td></tr>`,
    `<tr><td style="padding-bottom:22px;"><a href="${actionUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#4536b2;color:#ffffff;font-size:15px;font-weight:700;line-height:1;text-decoration:none;padding:14px 24px;border-radius:999px;">${buttonText}</a></td></tr>`,
    otp ? `<tr><td style="font-size:14px;line-height:1.6;color:#4b5a6d;padding-bottom:18px;">One-time code: <strong style="color:#172235;">${otp}</strong></td></tr>` : "",
    `<tr><td style="font-size:13px;line-height:1.6;color:#4b5a6d;padding-top:18px;padding-bottom:18px;border-top:1px solid #e6ecf3;">If the button does not work, copy and paste this link into the same browser:<br /><a href="${actionUrl}" style="color:#4536b2;word-break:break-all;">${actionUrl}</a></td></tr>`,
    `<tr><td style="font-size:12px;line-height:1.6;color:#6b7a8d;text-align:center;border-top:1px solid #e6ecf3;padding-top:18px;">Like It Out &copy; ${year}</td></tr>`,
    "</table></td></tr></table></body></html>",
  ].join("");
}

function readHookConfig(): HookConfig | null {
  const rawSecret = process.env.SUPABASE_SEND_EMAIL_HOOK_SECRET;
  const rawBaseUrl = process.env.SUPERMAILBOX_BASE_URL;
  const apiKey = process.env.SUPERMAILBOX_API_KEY?.trim() || "";
  const adminKey = process.env.SUPERMAILBOX_ADMIN_API_KEY?.trim() || "";
  const explicitMode = process.env.SUPERMAILBOX_MODE?.trim().toLowerCase();
  const mode: SupermailboxMode =
    explicitMode === "manual" || (!explicitMode && !apiKey && !!adminKey) ? "manual" : "transactional";
  const supermailboxKey = mode === "manual" ? adminKey || apiKey : apiKey;
  const supabase = getSupabaseConfig();
  if (!rawSecret || !rawBaseUrl || !supermailboxKey || !supabase) return null;

  const hookSecret = decodeWebhookSecret(rawSecret);
  if (!hookSecret) return null;

  let supermailboxBaseUrl: string;
  let supabaseUrl: string;
  try {
    const parsed = new URL(rawBaseUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    supermailboxBaseUrl = parsed.origin;
    const auth = new URL(supabase.url);
    if (auth.protocol !== "https:" && auth.protocol !== "http:") return null;
    supabaseUrl = auth.origin;
  } catch {
    return null;
  }

  const authTemplateKey = process.env.SUPERMAILBOX_AUTH_TEMPLATE_KEY?.trim() || "account_verification_mx8tkn77";
  const magicLinkTemplateKey =
    process.env.SUPERMAILBOX_MAGIC_LINK_TEMPLATE_KEY?.trim() || "likeitout_magic_link";
  const recoveryTemplateKey =
    process.env.SUPERMAILBOX_RECOVERY_TEMPLATE_KEY?.trim() || "likeitout_password_reset";
  const inviteTemplateKey =
    process.env.SUPERMAILBOX_INVITE_TEMPLATE_KEY?.trim() || "untitled_email_template_mx8ub214";
  const appOrigin = getAppOrigin()?.origin ?? "";

  return {
    mode,
    hookSecret,
    supermailboxBaseUrl,
    supermailboxKey,
    authTemplateKey,
    magicLinkTemplateKey,
    recoveryTemplateKey,
    inviteTemplateKey,
    supabaseUrl,
    appOrigin,
  };
}

/**
 * Verifies a Standard Webhooks signature sent by Supabase Auth Hooks.
 */
export function verifyStandardWebhookSignature(
  headers: Headers,
  rawBody: string,
  secret: Buffer,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const webhookId = headers.get("webhook-id")?.trim();
  const timestampRaw = headers.get("webhook-timestamp")?.trim();
  const signatureHeader = headers.get("webhook-signature")?.trim();
  if (!webhookId || !timestampRaw || !signatureHeader) return false;

  const timestamp = Number(timestampRaw);
  if (!Number.isInteger(timestamp) || Math.abs(nowSeconds - timestamp) > MAX_WEBHOOK_AGE_SECONDS) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(`${webhookId}.${timestampRaw}.${rawBody}`)
    .digest();

  for (const candidate of signatureHeader.split(/\s+/)) {
    const [version, encodedSig] = candidate.split(",", 2);
    if (version !== "v1" || !encodedSig) continue;
    const provided = Buffer.from(encodedSig, "base64");
    if (provided.length === expected.length && timingSafeEqual(provided, expected)) {
      return true;
    }
  }
  return false;
}

/**
 * Builds the verification URL and SupermailBox request body (transactional or manual)
 * from a Supabase Send Email Hook event.
 */
export function buildSupermailboxAuthRequest(
  event: HookPayload,
  webhookId: string,
  config: Pick<
    HookConfig,
    | "mode"
    | "authTemplateKey"
    | "magicLinkTemplateKey"
    | "recoveryTemplateKey"
    | "inviteTemplateKey"
    | "supabaseUrl"
    | "appOrigin"
  >,
) {
  const email = trimmedString(event.user?.email);
  const data = event.email_data;
  const tokenHash = trimmedString(data?.token_hash);
  const actionType = trimmedString(data?.email_action_type);
  if (!email || !tokenHash) return null;
  if (!Object.hasOwn(copyByAction, actionType)) return null;

  const siteOrigin = config.appOrigin || trimmedString(data?.site_url);
  let actionUrl: string;
  if (actionType === "invite") {
    if (!siteOrigin) return null;
    const inviteUrl = URL.parse("/auth/invite", siteOrigin);
    if (!inviteUrl || (inviteUrl.protocol !== "http:" && inviteUrl.protocol !== "https:")) return null;
    inviteUrl.hash = `token_hash=${encodeURIComponent(tokenHash)}`;
    actionUrl = inviteUrl.href;
  } else {
    const verifyUrl = new URL("/auth/v1/verify", config.supabaseUrl);
    verifyUrl.searchParams.set("token", tokenHash);
    verifyUrl.searchParams.set("type", actionType);
    const defaultCallback = siteOrigin ? `${siteOrigin}/auth/callback` : "";
    const rawRedirect = trimmedString(data?.redirect_to);
    let redirectTo = rawRedirect || defaultCallback;
    if (actionType === "recovery" && siteOrigin) {
      redirectTo = `${siteOrigin}/auth/callback?next=/auth/reset-password`;
    } else if (defaultCallback && (!rawRedirect || !rawRedirect.includes("/auth/callback"))) {
      redirectTo = defaultCallback;
    }
    if (redirectTo) verifyUrl.searchParams.set("redirect_to", redirectTo);
    actionUrl = verifyUrl.href;
  }

  const copy = copyByAction[actionType];
  const templateKey =
    actionType === "invite"
      ? config.inviteTemplateKey
      : actionType === "magiclink"
        ? config.magicLinkTemplateKey
        : actionType === "recovery"
          ? config.recoveryTemplateKey
          : config.authTemplateKey;
  const otp = trimmedString(data?.token);
  const rawName =
    trimmedString(event.user?.user_metadata?.display_name) ||
    trimmedString(event.user?.user_metadata?.full_name) ||
    email.split("@")[0] ||
    "Creator";
  const firstWord = rawName.split(/\s+/)[0] || "Creator";
  const firstName = firstWord.charAt(0).toUpperCase() + firstWord.slice(1);
  const currentYear = String(new Date().getUTCFullYear());

  if (config.mode === "manual") {
    return {
      path: "/v1/send/manual" as const,
      headerName: "x-admin-api-key" as const,
      body: {
        recipient: [email],
        recipientType: "bulk",
        subject: copy.heading,
        htmlBody: renderAuthEmailHtml({
          heading: copy.heading,
          message: copy.message,
          buttonText: copy.buttonText,
          actionUrl,
          otp,
        }),
        templateKey,
      },
    };
  }

  return {
    path: "/v1/send/transactional" as const,
    headerName: "x-api-key" as const,
    body: {
      to: email,
      templateKey,
      productCode: "likeitout",
      fromName: "LikeItOut",
      idempotencyKey: `supabase-auth-${webhookId}`,
      variables: {
        appName: "Like It Out",
        actionType,
        heading: copy.heading,
        message: copy.message,
        buttonText: copy.buttonText,
        actionUrl,
        ConfirmationURL: actionUrl,
        confirmation_url: actionUrl,
        verify_url: actionUrl,
        reset_url: actionUrl,
        RecoveryURL: actionUrl,
        magic_link: actionUrl,
        otp,
        Token: otp,
        token: otp,
        first_name: firstName,
        action_url: actionUrl,
        verification_url: actionUrl,
        otp_code: otp,
        company_name: "Like It Out",
        company_address: "India",
        current_year: currentYear,
      },
    },
  };
}

export async function dispatchSupabaseSendEmailHook(request: Request) {
  const startedAt = performance.now();
  if (process.env.MAIL_ON?.trim().toLowerCase() === "false") {
    return { ok: false as const, status: 503, error: "mail_disabled" };
  }

  const config = readHookConfig();
  if (!config) {
    return { ok: false as const, status: 503, error: "email_hook_unconfigured" };
  }

  const rawBody = await request.text();
  if (!verifyStandardWebhookSignature(request.headers, rawBody, config.hookSecret)) {
    return { ok: false as const, status: 401, error: "invalid_webhook_signature" };
  }

  let parsed: HookPayload;
  try {
    const payload: unknown = JSON.parse(rawBody);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return { ok: false as const, status: 400, error: "invalid_payload" };
    }
    parsed = payload as HookPayload;
  } catch {
    return { ok: false as const, status: 400, error: "invalid_payload" };
  }

  const webhookId = request.headers.get("webhook-id")?.trim() || "unknown";
  const dispatch = buildSupermailboxAuthRequest(parsed, webhookId, config);
  if (!dispatch) {
    return { ok: false as const, status: 400, error: "incomplete_email_event" };
  }

  const remainingMs = Math.max(0, PROVIDER_TIMEOUT_MS - Math.ceil(performance.now() - startedAt));
  const deadline = AbortSignal.timeout(remainingMs);
  const options = {
    method: "POST",
    headers: {
      "content-type": "application/json",
      [dispatch.headerName]: config.supermailboxKey,
    },
    body: JSON.stringify(dispatch.body),
    redirect: "error",
    signal: AbortSignal.any([request.signal, deadline]),
  } satisfies RequestInit;
  const endpoint = `${config.supermailboxBaseUrl}${dispatch.path}`;

  try {
    let response = await fetch(endpoint, options);
    if (
      config.mode === "transactional" &&
      RETRYABLE_PROVIDER_STATUSES.has(response.status) &&
      performance.now() - startedAt < QUICK_RETRY_WINDOW_MS
    ) {
      void response.body?.cancel().catch(() => {});
      // Both attempts use the same idempotency key and share the original deadline.
      response = await fetch(endpoint, options);
    }

    void response.body?.cancel().catch(() => {});
    if (!response.ok) {
      return { ok: false as const, status: 502, error: "supermailbox_rejected", providerStatus: response.status };
    }
    return { ok: true as const };
  } catch {
    return { ok: false as const, status: 502, error: deadline.aborted ? "supermailbox_timeout" : "supermailbox_unreachable" };
  }
}

const DEFAULT_WELCOME_TEMPLATE_KEY = "likeitout_welcome";
const DEFAULT_WELCOME_COINS_TEMPLATE_KEY = "likeitout_welcome_coins";
const DEFAULT_COINS_DELAY_MS = 3_000;

function resolveFirstName(displayName: string | undefined, email: string): string {
  const rawName = trimmedString(displayName) || email.split("@")[0] || "Creator";
  const firstWord = rawName.split(/\s+/)[0] || "Creator";
  return firstWord.charAt(0).toUpperCase() + firstWord.slice(1);
}

async function sendTransactionalTemplate(params: {
  baseUrl: string;
  apiKey: string;
  to: string;
  templateKey: string;
  idempotencyKey: string;
  firstName: string;
  actionUrl: string;
}) {
  const currentYear = String(new Date().getUTCFullYear());
  const response = await fetch(`${params.baseUrl}/v1/send/transactional`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": params.apiKey,
    },
    body: JSON.stringify({
      to: params.to,
      templateKey: params.templateKey,
      productCode: "likeitout",
      fromName: "LikeItOut",
      idempotencyKey: params.idempotencyKey,
      variables: {
        appName: "Like It Out",
        first_name: params.firstName,
        action_url: params.actionUrl,
        actionUrl: params.actionUrl,
        company_name: "Like It Out",
        company_address: "India",
        current_year: currentYear,
      },
    }),
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  void response.body?.cancel().catch(() => {});
  return response;
}

/**
 * Sends the Welcome email immediately after account verification, then sends
 * the 100 Coins Credited email shortly afterwards. Both calls use scoped
 * user-level idempotency keys so SupermailBox delivers each email only once.
 */
export async function sendWelcomeAndCoinsEmails(params: {
  userId: string;
  email: string;
  displayName?: string;
  appOrigin: string;
  coinsDelayMs?: number;
}) {
  if (process.env.MAIL_ON?.trim().toLowerCase() === "false") return;
  const rawBaseUrl = process.env.SUPERMAILBOX_BASE_URL?.trim();
  const apiKey = process.env.SUPERMAILBOX_API_KEY?.trim();
  if (!rawBaseUrl || !apiKey) return;

  let baseUrl: string;
  try {
    const parsed = new URL(rawBaseUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return;
    baseUrl = parsed.origin;
  } catch {
    return;
  }

  const email = trimmedString(params.email);
  if (!params.userId || !email) return;

  const welcomeTemplateKey =
    process.env.SUPERMAILBOX_WELCOME_TEMPLATE_KEY?.trim() || DEFAULT_WELCOME_TEMPLATE_KEY;
  const coinsTemplateKey =
    process.env.SUPERMAILBOX_WELCOME_COINS_TEMPLATE_KEY?.trim() || DEFAULT_WELCOME_COINS_TEMPLATE_KEY;
  const firstName = resolveFirstName(params.displayName, email);
  const delayMs = params.coinsDelayMs ?? DEFAULT_COINS_DELAY_MS;

  try {
    const welcomeRes = await sendTransactionalTemplate({
      baseUrl,
      apiKey,
      to: email,
      templateKey: welcomeTemplateKey,
      idempotencyKey: `likeitout-welcome-${params.userId}`,
      firstName,
      actionUrl: new URL("/dashboard", params.appOrigin).href,
    });
    if (!welcomeRes.ok) {
      console.warn("Welcome email failed", { providerStatus: welcomeRes.status });
    }
  } catch {
    console.warn("Welcome email failed", { reason: "provider_unreachable" });
  }

  if (delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  try {
    const coinsRes = await sendTransactionalTemplate({
      baseUrl,
      apiKey,
      to: email,
      templateKey: coinsTemplateKey,
      idempotencyKey: `likeitout-welcome-coins-${params.userId}`,
      firstName,
      actionUrl: new URL("/wallet", params.appOrigin).href,
    });
    if (!coinsRes.ok) {
      console.warn("Welcome coins email failed", { providerStatus: coinsRes.status });
    }
  } catch {
    console.warn("Welcome coins email failed", { reason: "provider_unreachable" });
  }
}
