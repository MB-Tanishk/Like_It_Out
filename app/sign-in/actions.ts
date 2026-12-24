"use server";

import { redirect } from "next/navigation";
import type { AuthError } from "@supabase/supabase-js";
import { getAppOrigin } from "@/lib/supabase/config";
import { isAuthTemporarilyUnavailable, sessionFailure } from "@/lib/identity/session-errors";
import { isInviteOnly } from "@/lib/identity/auth-mode";
import { profileValues, saveCreatorProfile, signupProfileValues } from "@/lib/identity/profile";
import { createSupabaseClient } from "@/lib/supabase/server";

function buildAuthRedirect(originPath: string, mode: string, status: string, extra?: Record<string, string>) {
  const base = originPath === "/sign-up" ? "/sign-up" : originPath === "/forgot-password" ? "/forgot-password" : "/sign-in";
  const params = new URLSearchParams();
  if (base === "/sign-in" && (mode === "signup" || mode === "forgot")) params.set("mode", mode);
  params.set("status", status);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v) params.set(k, v);
    }
  }
  return `${base}?${params.toString()}`;
}

function isValidEmail(email: string) {
  return Boolean(email && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
}

function isValidPassword(password: string) {
  return password.length >= 8 && password.length <= 128;
}

function mapSupabaseAuthError(error: AuthError) {
  if (error.status === 429 || error.code === "over_email_send_rate_limit") return "throttled";
  if (isAuthTemporarilyUnavailable(error)) return "unavailable";
  if (error.code === "email_not_confirmed") return "unverified";
  if (error.code === "invalid_credentials") return "wrong-credentials";
  if (error.code === "user_already_exists" || error.code === "email_exists") return "already-exists";
  if (error.code === "weak_password") return "weak-password";
  if (error.code === "email_address_invalid" || error.code === "validation_failed") return "invalid";
  return "failed";
}

function mapEmailAuthError(error: AuthError) {
  const status = mapSupabaseAuthError(error);
  if (
    status === "unavailable" ||
    error.code === "hook_timeout" ||
    error.code === "hook_timeout_after_retry"
  ) {
    return "email-unavailable";
  }
  return status;
}

export async function signIn(form: FormData) {
  const originPath = String(form.get("origin_path") ?? "/sign-in");
  const modeRaw = String(form.get("mode") ?? "signin").trim();
  const mode = modeRaw === "signup" || modeRaw === "forgot" || modeRaw === "resend" ? modeRaw : "signin";
  const email = String(form.get("email") ?? "").trim();

  if (!isValidEmail(email)) {
    redirect(buildAuthRedirect(originPath, mode, "invalid"));
  }

  const inviteOnly = isInviteOnly();
  const cookieWrites: Array<() => void> = [];
  const client = await createSupabaseClient(cookieWrites);
  const origin = getAppOrigin();
  if (!client || !origin) {
    redirect(buildAuthRedirect(originPath, mode, "unavailable"));
  }

  const callbackUrl = new URL("/auth/callback", origin).href;

  // 1. Forgot Password / Reset Request
  if (mode === "forgot") {
    const resetRedirect = new URL("/auth/callback?next=/auth/reset-password", origin).href;
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: resetRedirect });
    if (!error) {
      for (const write of cookieWrites) write();
      redirect(buildAuthRedirect(originPath, mode, "reset-sent"));
    }
    const mapped = mapEmailAuthError(error);
    // Avoid leaking whether an email exists on unknown/not-found errors
    if (mapped === "failed") {
      redirect(buildAuthRedirect(originPath, mode, "reset-sent"));
    }
    redirect(buildAuthRedirect(originPath, mode, mapped));
  }

  // 2. Resend Signup Verification Email
  if (mode === "resend") {
    const { error } = await client.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: callbackUrl },
    });
    if (!error) {
      for (const write of cookieWrites) write();
      redirect(buildAuthRedirect(originPath, "signin", "verify-resent"));
    }
    const status = mapEmailAuthError(error);
    const resendStatus = status === "throttled" ? "verify-throttled" : "verify-resend-failed";
    redirect(buildAuthRedirect(originPath, "signin", resendStatus));
  }

  // 3. Sign Up (Email + Password + Onboarding Details)
  if (mode === "signup") {
    if (inviteOnly) {
      redirect(buildAuthRedirect(originPath, mode, "invite-only"));
    }

    const password = String(form.get("password") ?? "");
    const confirmPassword = String(form.get("confirm_password") ?? "");
    if (!isValidPassword(password)) {
      redirect(buildAuthRedirect(originPath, mode, "weak-password"));
    }
    if (password !== confirmPassword) {
      redirect(buildAuthRedirect(originPath, mode, "password-mismatch"));
    }

    const details = signupProfileValues({
      display_name: form.get("display_name"),
      phone_number: form.get("phone_number"),
      niche: form.get("niche"),
      language: form.get("language"),
      is_public: form.get("is_public") === "on",
    });
    if (!details) {
      redirect(buildAuthRedirect(originPath, mode, "invalid-details"));
    }

    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: callbackUrl,
        data: details,
      },
    });

    if (error) {
      const status = error.code === "signup_disabled" ? "invite-only" : mapEmailAuthError(error);
      redirect(buildAuthRedirect(originPath, mode, status));
    }

    // Supabase returns a user with empty identities when email is already registered (if enumeration protection is on)
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      redirect(buildAuthRedirect(originPath, mode, "already-exists"));
    }

    if (data.session && data.user && data.user.email_confirmed_at) {
      const profile = profileValues(details);
      if (profile) {
        await saveCreatorProfile(client, data.user.id, profile);
      }
      for (const write of cookieWrites) write();
      redirect("/dashboard");
    }

    for (const write of cookieWrites) write();
    redirect(buildAuthRedirect(originPath, mode, "verify-sent"));
  }

  // 4. Sign In (Password OR Magic Link)
  const authMethod = String(form.get("auth_method") ?? "").trim();
  const hasPasswordField = form.has("password");
  const password = String(form.get("password") ?? "");

  if (authMethod === "password" || (hasPasswordField && authMethod !== "magiclink")) {
    if (!password) {
      redirect(buildAuthRedirect(originPath, "signin", "wrong-credentials"));
    }

    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (!error && data.session) {
      for (const write of cookieWrites) write();
      redirect("/dashboard");
    }
    if (error) {
      console.error("[auth] password sign-in failed", { status: error.status, code: error.code });
    }
    const mapped = error ? mapSupabaseAuthError(error) : "failed";
    redirect(buildAuthRedirect(originPath, "signin", mapped, mapped === "unverified" ? { method: "password" } : undefined));
  }

  // Magic-link sign in (also keeps direct { email } form submissions compatible)
  const magicLinkMethod = authMethod === "magiclink" ? { method: "magiclink" } : undefined;
  const { error } = await client.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: callbackUrl,
      shouldCreateUser: !inviteOnly,
    },
  });

  if (!error) {
    for (const write of cookieWrites) write();
    redirect(buildAuthRedirect(originPath, "signin", "sent", magicLinkMethod));
  }
  if (inviteOnly && ["otp_disabled", "signup_disabled", "user_not_found"].includes(error.code ?? "")) {
    redirect(buildAuthRedirect(originPath, "signin", "sent", magicLinkMethod));
  }
  redirect(buildAuthRedirect(originPath, "signin", mapEmailAuthError(error), magicLinkMethod));
}

export async function updatePassword(form: FormData) {
  const password = String(form.get("password") ?? "");
  const confirmPassword = String(form.get("confirm_password") ?? "");
  const returnTo = String(form.get("return_to") ?? "/profile");
  const safeTarget = returnTo === "/auth/reset-password" ? "/auth/reset-password" : "/profile";

  if (!isValidPassword(password)) {
    redirect(`${safeTarget}?status=weak-password`);
  }
  if (password !== confirmPassword) {
    redirect(`${safeTarget}?status=password-mismatch`);
  }

  const cookieWrites: Array<() => void> = [];
  const client = await createSupabaseClient(cookieWrites);
  if (!client) {
    redirect(`${safeTarget}?status=unavailable`);
  }

  const { data: userData, error: userErr } = await client.auth.getUser();
  if (userErr || !userData.user) {
    redirect(safeTarget === "/auth/reset-password" ? "/auth/reset-password?status=expired" : "/sign-in?status=session-required");
  }

  const { error } = await client.auth.updateUser({ password });
  if (error) {
    redirect(`${safeTarget}?status=${mapSupabaseAuthError(error)}`);
  }

  for (const write of cookieWrites) write();
  if (safeTarget === "/auth/reset-password") {
    redirect("/dashboard?auth=password-updated");
  }
  redirect("/profile?status=password-updated");
}

export async function signOut() {
  const client = await createSupabaseClient();
  if (!client) redirect("/dashboard?auth=signout-unavailable");

  const { error } = await client.auth.signOut({ scope: "local" });
  if (error && sessionFailure(error) !== "unauthenticated") redirect("/dashboard?auth=signout-unavailable");
  redirect("/sign-in?status=signed-out");
}
