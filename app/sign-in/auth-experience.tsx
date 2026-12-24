"use client";

import Link from "next/link";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { ChoiceChips } from "@/app/choice-chips";
import { PasswordInput } from "@/app/password-input";
import { languages, niches } from "@/lib/campaigns/listings";
import { ui } from "../ui";
import { Icon } from "../ui-icon";
import { signIn } from "./actions";

type AuthMode = "signin" | "signup" | "forgot";
type SignInMethod = "password" | "magiclink";

type AuthExperienceProps = {
  initialMode: AuthMode;
  initialMethod?: SignInMethod;
  originPath: "/sign-in" | "/sign-up" | "/forgot-password";
  status?: string;
  inviteOnly: boolean;
  ready: boolean;
  unavailable: boolean;
};

const statusConfig: Record<string, { tone: "error" | "success" | "info"; text: string }> = {
  sent: {
    tone: "success",
    text: "We sent a one-click sign-in link to your inbox. Open it in this same browser to continue.",
  },
  "verify-sent": {
    tone: "success",
    text: "Account created! Check your email inbox and click the verification link in this browser to activate your account.",
  },
  "verify-resent": {
    tone: "success",
    text: "If this email still needs verification, a fresh link will arrive. Open it in this browser.",
  },
  "verify-resend-failed": {
    tone: "error",
    text: "We couldn't resend your verification email. Wait a moment and try again below.",
  },
  "verify-throttled": {
    tone: "info",
    text: "A verification link was requested recently. Check your inbox or wait before requesting another link.",
  },
  "reset-sent": {
    tone: "success",
    text: "If an account exists for that email, we sent a password reset link. Open it in this browser to choose a new password.",
  },
  invalid: {
    tone: "error",
    text: "Enter a valid email address.",
  },
  "wrong-credentials": {
    tone: "error",
    text: "Incorrect email or password. Try again, use a magic link, or reset your password.",
  },
  unverified: {
    tone: "info",
    text: "Your email address is not verified yet. Open the verification link from your inbox or resend it below.",
  },
  "already-exists": {
    tone: "info",
    text: "An account with this email already exists. Sign in with your password or reset it if needed.",
  },
  "weak-password": {
    tone: "error",
    text: "Use a stronger password with at least 8 characters.",
  },
  "password-mismatch": {
    tone: "error",
    text: "Passwords did not match. Re-enter both fields and try again.",
  },
  "invalid-details": {
    tone: "error",
    text: "Check your name, mobile number (10–15 digits), niche, and language before continuing.",
  },
  throttled: {
    tone: "info",
    text: "Too many requests in a short time. Check your inbox for the latest email or wait a few seconds before trying again.",
  },
  "email-unavailable": {
    tone: "error",
    text: "Email delivery is temporarily unavailable. Please try again in a moment.",
  },
  failed: {
    tone: "error",
    text: "Something went wrong while completing your request. Wait a moment and try again.",
  },
  expired: {
    tone: "error",
    text: "That link has expired or was already used. Request a fresh one from this browser.",
  },
  unavailable: {
    tone: "error",
    text: "Authentication is temporarily unavailable. Please try again in a moment.",
  },
  "session-required": {
    tone: "info",
    text: "Sign in to access your workspace.",
  },
  "signed-out": {
    tone: "success",
    text: "You signed out of this browser.",
  },
  "invite-only": {
    tone: "info",
    text: "Like It Out is currently in an invite-only pilot. Use your invited email on the Sign in tab or open your invitation email.",
  },
};

const verificationStatuses = new Set(["unverified", "verify-sent", "verify-resent", "verify-resend-failed", "verify-throttled"]);

function SubmitAuthButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={`${ui.btnPrimary} w-full justify-center py-3 text-[0.94rem]`} type="submit" disabled={pending}>
      {pending ? pendingLabel : label}
      {!pending && <Icon name="arrow" size={18} />}
    </button>
  );
}

function ResendVerificationButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`${ui.btnSecondary} min-h-[36px] px-3 py-1.5 text-xs`} disabled={pending}>
      {pending ? "Sending…" : "Resend verification"}
    </button>
  );
}

function isPhoneInputValid(value: string) {
  const compact = value.trim().replace(/[\s()-]+/g, "");
  return /^\+?[0-9]{10,15}$/.test(compact);
}

export function AuthExperience({
  initialMode,
  initialMethod = "password",
  originPath,
  status,
  inviteOnly,
  ready,
  unavailable,
}: AuthExperienceProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [signInMethod, setSignInMethod] = useState<SignInMethod>(initialMethod);
  const [step, setStep] = useState<1 | 2>(1);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [niche, setNiche] = useState<string>("lifestyle");
  const [language, setLanguage] = useState<string>("en");
  const [isPublic, setIsPublic] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  const resolvedStatus = unavailable ? "unavailable" : status;
  const isVerificationSentView = resolvedStatus === "verify-sent" || resolvedStatus === "verify-resent";
  const statusInfo = resolvedStatus && Object.hasOwn(statusConfig, resolvedStatus) ? statusConfig[resolvedStatus] : null;
  const statusText =
    resolvedStatus === "sent" && inviteOnly && mode === "signin"
      ? "If your account is ready, a sign-in link will arrive. For your first visit, open your invitation email."
      : statusInfo?.text ?? null;

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setStepError(null);
    if (nextMode === "signup") setStep(1);
  }

  function handleContinueStep() {
    const trimmedName = displayName.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName || trimmedName.length > 80) {
      setStepError("Enter your name or creator name (up to 80 characters).");
      return;
    }
    if (!isPhoneInputValid(phoneNumber)) {
      setStepError("Enter a valid 10-digit mobile number (with or without +91).");
      return;
    }
    if (!trimmedEmail || trimmedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setStepError("Enter a valid email address for verification.");
      return;
    }
    if (password.length < 8) {
      setStepError("Choose a password with at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setStepError("Passwords do not match. Re-enter the same password.");
      return;
    }
    setStepError(null);
    setStep(2);
  }

  const toneClasses = {
    error: "border border-error/25 bg-error-wash text-error",
    success: "border border-success/25 bg-mint text-success",
    info: "border border-accent/20 bg-sky text-ink",
  };

  return (
    <section
      className="my-5 grid grid-cols-1 items-stretch gap-6 lg:my-10 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:gap-8"
      aria-labelledby="auth-heading"
    >
      {/* Left editorial showcase */}
      <div className="flex flex-col justify-between gap-8 rounded-[26px] border border-line bg-sky p-6 sm:p-10">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-paper px-3 py-1 text-xs font-extrabold text-ink">
            <Icon name="coin" size={15} />
            100 welcome coins on signup
          </span>

          <h1
            id="auth-heading"
            className="mt-4 max-w-[13ch] font-display text-[clamp(2.75rem,9vw,4.3rem)] leading-[0.94] tracking-[-0.015em] text-ink"
          >
            {mode === "signup"
              ? "Join Like It Out in a minute."
              : mode === "forgot"
                ? "Recover your account access."
                : "Welcome back to Like It Out."}
          </h1>

          <p className="mt-4 max-w-[42ch] text-[1.02rem] leading-relaxed text-muted">
            {mode === "signup"
              ? "Set up your creator profile with a secure password, receive 100 welcome coins, and connect with creators across India."
              : mode === "forgot"
                ? "Enter your registered email and we will send a secure link to set a new password."
                : "Sign in with your email and password, or switch to a one-click magic link anytime."}
          </p>
        </div>

        <div className="divide-y divide-field-line/35 border-y border-field-line/45">
          <div className="flex items-start gap-3.5 py-3.5">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl border border-ink bg-paper text-ink">
              <Icon name="discover" size={19} />
            </span>
            <div>
              <p className="m-0 text-sm font-extrabold text-ink">Discover creators by niche &amp; language</p>
              <p className="m-0 text-sm text-muted">Browse public Instagram, Facebook, and YouTube posts across 7 languages.</p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 py-3.5">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl border border-ink bg-mint text-ink">
              <Icon name="wallet" size={19} />
            </span>
            <div>
              <p className="m-0 text-sm font-extrabold text-ink">Free &amp; open points economy</p>
              <p className="m-0 text-sm text-muted">Start with 100 internal coins. No subscriptions, cash charges, or hidden fees.</p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 py-3.5">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl border border-ink bg-lavender text-ink">
              <Icon name="shield" size={19} />
            </span>
            <div>
              <p className="m-0 text-sm font-extrabold text-ink">Your credentials &amp; phone stay private</p>
              <p className="m-0 text-sm text-muted">We never ask for social media passwords and never share your email or mobile number.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right auth + onboarding card */}
      <div className="flex flex-col justify-between rounded-[26px] border border-line bg-paper p-5 sm:p-8 lg:p-10">
        {isVerificationSentView ? (
          <div className="my-auto flex flex-col items-center py-8 text-center">
            <span className="mb-5 grid size-16 place-items-center rounded-full border border-ink bg-mint text-ink">
              <Icon name="mail" size={28} />
            </span>
            <h2 className="m-0 text-2xl font-extrabold text-ink sm:text-3xl">Verification mail sent</h2>
            <p className="mt-3 mb-7 max-w-sm text-sm leading-relaxed text-muted sm:text-base">
              Verification mail has been sent to your email. Please verify your email address from your inbox to activate your account.
            </p>
            <a
              href="https://mail.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className={`${ui.btnPrimary} w-full max-w-xs justify-center py-3 text-[0.95rem]`}
            >
              Open Gmail
              <Icon name="arrow" size={18} />
            </a>
            <a
              href="/sign-in"
              className="mt-5 text-sm font-bold text-muted underline underline-offset-4 hover:text-ink"
            >
              Back to Sign in
            </a>
          </div>
        ) : (
        <div>
          {/* Mode switcher */}
          <div
            className="mb-6 grid grid-cols-2 gap-1.5 rounded-full border border-line bg-page p-1"
            role="tablist"
            aria-label="Account access mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signin" || mode === "forgot"}
              onClick={() => switchMode("signin")}
              className={`min-h-[40px] cursor-pointer rounded-full px-4 py-2 text-sm font-extrabold transition ${
                mode === "signin" || mode === "forgot" ? "bg-ink text-paper shadow-xs" : "text-muted hover:text-ink"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              onClick={() => switchMode("signup")}
              className={`min-h-[40px] cursor-pointer rounded-full px-4 py-2 text-sm font-extrabold transition ${
                mode === "signup" ? "bg-ink text-paper shadow-xs" : "text-muted hover:text-ink"
              }`}
            >
              Create account
            </button>
          </div>

          {/* Server status banners */}
          {statusText && statusInfo && (
            <div
              className={`mb-5 rounded-2xl px-4 py-3.5 text-sm font-semibold ${toneClasses[statusInfo.tone]}`}
              role={statusInfo.tone === "error" ? "alert" : "status"}
            >
              <p className="m-0 flex items-start gap-2.5">
                <span className="mt-0.5 shrink-0">
                  <Icon name={statusInfo.tone === "success" ? "check" : "mail"} size={18} />
                </span>
                <span>{statusText}</span>
              </p>

              {resolvedStatus && verificationStatuses.has(resolvedStatus) && (
                <form action={signIn} className="mt-3 flex flex-wrap items-center gap-2 pl-7">
                  <input type="hidden" name="mode" value="resend" />
                  <input type="hidden" name="origin_path" value={originPath} />
                  <input
                    className="min-h-[36px] min-w-[12rem] flex-1 rounded-lg border border-field-line bg-paper px-3 py-1.5 text-xs font-medium text-ink"
                    name="email"
                    type="email"
                    aria-label="Email address for verification"
                    autoComplete="email"
                    placeholder="Re-enter your email to resend"
                    defaultValue={email}
                    required
                    maxLength={254}
                  />
                  <ResendVerificationButton />
                </form>
              )}

              {resolvedStatus === "already-exists" && (
                <div className="mt-2.5 flex flex-wrap gap-3 pl-7 text-xs">
                  <button
                    type="button"
                    onClick={() => switchMode("signin")}
                    className="cursor-pointer font-extrabold text-accent underline underline-offset-4"
                  >
                    Go to Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode("forgot")}
                    className="cursor-pointer font-extrabold text-ink underline underline-offset-4"
                  >
                    Reset password
                  </button>
                </div>
              )}
            </div>
          )}

          {!ready || unavailable ? (
            <div className="rounded-2xl border border-line bg-page p-5 text-sm text-muted">
              <p className="m-0 font-bold text-ink">Authentication is currently unavailable.</p>
              <p className="mt-1.5 mb-0">Check back shortly or reopen an existing verification link in this browser.</p>
            </div>
          ) : mode === "forgot" ? (
            <div>
              <div className="mb-5">
                <h2 className="m-0 text-2xl font-extrabold text-ink">Reset your password</h2>
                <p className="mt-1 mb-0 text-sm text-muted">
                  Enter your email address and we will send a password reset link.
                </p>
              </div>

              <form className="grid gap-4" action={signIn}>
                <input type="hidden" name="mode" value="forgot" />
                <input type="hidden" name="origin_path" value={originPath} />

                <label className={ui.fieldLabel} htmlFor="forgot-email">
                  Email address
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted">
                      <Icon name="mail" size={18} />
                    </span>
                    <input
                      className={`${ui.input} pl-10`}
                      id="forgot-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      required
                      maxLength={254}
                    />
                  </div>
                </label>

                <SubmitAuthButton label="Send reset link" pendingLabel="Sending reset link…" />
              </form>

              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-extrabold text-accent underline underline-offset-4"
                >
                  <Icon name="back" size={15} /> Back to Sign in
                </button>
              </div>
            </div>
          ) : mode === "signin" ? (
            <div>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="m-0 text-2xl font-extrabold text-ink">Sign in to your account</h2>
                  <p className="mt-1 mb-0 text-sm text-muted">
                    {signInMethod === "password"
                      ? "Enter your email and password to continue."
                      : inviteOnly
                        ? "Pilot access is invite-only. Enter your invited email address."
                        : "Enter your email and we will send a magic sign-in link."}
                  </p>
                </div>
              </div>

              {/* Password vs Magic Link sub-switch */}
              <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl border border-line bg-page p-1">
                <button
                  type="button"
                  onClick={() => setSignInMethod("password")}
                  className={`min-h-[34px] cursor-pointer rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                    signInMethod === "password" ? "bg-paper text-ink shadow-xs" : "text-muted hover:text-ink"
                  }`}
                >
                  Email &amp; Password
                </button>
                <button
                  type="button"
                  onClick={() => setSignInMethod("magiclink")}
                  className={`min-h-[34px] cursor-pointer rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                    signInMethod === "magiclink" ? "bg-paper text-ink shadow-xs" : "text-muted hover:text-ink"
                  }`}
                >
                  Magic Link
                </button>
              </div>

              <form className="grid gap-4" action={signIn}>
                <input type="hidden" name="mode" value="signin" />
                <input type="hidden" name="auth_method" value={signInMethod} />
                <input type="hidden" name="origin_path" value={originPath} />

                <label className={ui.fieldLabel} htmlFor="signin-email">
                  Email address
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted">
                      <Icon name="mail" size={18} />
                    </span>
                    <input
                      className={`${ui.input} pl-10`}
                      id="signin-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      required
                      maxLength={254}
                    />
                  </div>
                </label>

                {signInMethod === "password" && (
                  <div className="grid gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[0.88rem] font-bold text-ink" htmlFor="signin-password">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => switchMode("forgot")}
                        className="cursor-pointer text-xs font-extrabold text-accent underline underline-offset-4"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <PasswordInput
                      id="signin-password"
                      name="password"
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={setPassword}
                      minLength={1}
                    />
                  </div>
                )}

                <SubmitAuthButton
                  label={signInMethod === "password" ? "Sign in" : "Send sign-in link"}
                  pendingLabel={signInMethod === "password" ? "Signing in…" : "Sending link…"}
                />
              </form>

              <div className="mt-6 rounded-2xl border border-line bg-page px-4 py-3.5 text-sm text-muted">
                <p className="m-0">
                  First time on Like It Out?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("signup")}
                    className="cursor-pointer font-extrabold text-accent underline underline-offset-4"
                  >
                    {inviteOnly ? "See how pilot invites work" : "Create your creator account"}
                  </button>
                </p>
              </div>
            </div>
          ) : inviteOnly ? (
            <div className="rounded-2xl border border-line bg-page p-5">
              <h2 className="m-0 text-xl font-extrabold text-ink">Pilot is invite-only right now</h2>
              <p className="mt-2 mb-4 text-sm leading-relaxed text-muted">
                New accounts are enrolled by invitation during the pilot. If you received an invitation email, open the
                link inside it to activate your account and claim your 100 welcome coins.
              </p>
              <button type="button" onClick={() => switchMode("signin")} className={ui.btnSecondary}>
                Already invited? Go to Sign in
              </button>
            </div>
          ) : (
            <div>
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="m-0 text-2xl font-extrabold text-ink">Create your account</h2>
                  <p className="mt-1 mb-0 text-sm text-muted">
                    {step === 1
                      ? "Step 1 of 2 — Your name, number, email & password"
                      : "Step 2 of 2 — Creator preferences & verification"}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-lavender px-3 py-1 text-xs font-extrabold text-ink">
                  {step} / 2
                </span>
              </div>

              {/* Step progress bar */}
              <div className="mb-5 grid grid-cols-2 gap-2" aria-hidden="true">
                <div className="h-1.5 rounded-full bg-accent" />
                <div className={`h-1.5 rounded-full transition-colors ${step === 2 ? "bg-accent" : "bg-line"}`} />
              </div>

              {stepError && (
                <p className="mb-4 rounded-xl border border-error/25 bg-error-wash px-4 py-3 text-sm font-semibold text-error" role="alert">
                  {stepError}
                </p>
              )}

              <form className="grid gap-3.5" action={signIn}>
                <input type="hidden" name="mode" value="signup" />
                <input type="hidden" name="origin_path" value={originPath} />
                <input type="hidden" name="display_name" value={displayName} />
                <input type="hidden" name="phone_number" value={phoneNumber} />
                <input type="hidden" name="email" value={email} />
                <input type="hidden" name="password" value={password} />
                <input type="hidden" name="confirm_password" value={confirmPassword} />
                <input type="hidden" name="niche" value={niche} />
                <input type="hidden" name="language" value={language} />
                {isPublic && <input type="hidden" name="is_public" value="on" />}

                {step === 1 ? (
                  <>
                    <label className={ui.fieldLabel} htmlFor="signup-name">
                      Full name or creator name
                      <input
                        className={ui.input}
                        id="signup-name"
                        type="text"
                        autoComplete="name"
                        placeholder="e.g. Aarav Sharma"
                        value={displayName}
                        onChange={(event) => setDisplayName(event.target.value)}
                        required
                        maxLength={80}
                      />
                    </label>

                    <label className={ui.fieldLabel} htmlFor="signup-phone">
                      Mobile number
                      <div className="relative">
                        <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted">
                          <Icon name="phone" size={17} />
                        </span>
                        <input
                          className={`${ui.input} pl-10`}
                          id="signup-phone"
                          type="tel"
                          autoComplete="tel"
                          inputMode="tel"
                          placeholder="+91 98765 43210"
                          value={phoneNumber}
                          onChange={(event) => setPhoneNumber(event.target.value)}
                          required
                          maxLength={20}
                        />
                      </div>
                      <span className="text-xs font-medium text-muted">
                        Kept private for account support — never shown publicly.
                      </span>
                    </label>

                    <label className={ui.fieldLabel} htmlFor="signup-email">
                      Email address
                      <div className="relative">
                        <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted">
                          <Icon name="mail" size={18} />
                        </span>
                        <input
                          className={`${ui.input} pl-10`}
                          id="signup-email"
                          type="email"
                          autoComplete="email"
                          placeholder="you@example.com"
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          required
                          maxLength={254}
                        />
                      </div>
                    </label>

                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <label className={ui.fieldLabel} htmlFor="signup-password">
                        Password
                        <PasswordInput
                          id="signup-password"
                          autoComplete="new-password"
                          placeholder="Min 8 characters"
                          value={password}
                          onChange={setPassword}
                        />
                      </label>

                      <label className={ui.fieldLabel} htmlFor="signup-confirm-password">
                        Confirm password
                        <PasswordInput
                          id="signup-confirm-password"
                          autoComplete="new-password"
                          placeholder="Re-enter password"
                          value={confirmPassword}
                          onChange={setConfirmPassword}
                        />
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={handleContinueStep}
                      className={`${ui.btnPrimary} mt-1 w-full justify-center py-3 text-[0.94rem]`}
                    >
                      Continue to creator profile
                      <Icon name="arrow" size={18} />
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-page px-3.5 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="m-0 truncate font-extrabold text-ink">{displayName.trim()}</p>
                        <p className="m-0 truncate text-muted">{phoneNumber.trim()} · {email.trim()}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setStepError(null);
                          setStep(1);
                        }}
                        className="cursor-pointer font-extrabold text-accent underline underline-offset-4"
                      >
                        Edit
                      </button>
                    </div>

                    <ChoiceChips label="What do you create?" choices={niches} value={niche} onChange={setNiche} />
                    <ChoiceChips label="Primary content language" choices={languages} value={language} onChange={setLanguage} />

                    <label className="flex min-h-[42px] cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-page px-3.5 py-3 text-sm">
                      <input
                        className="mt-0.5 size-[18px] flex-none accent-accent"
                        type="checkbox"
                        checked={isPublic}
                        onChange={(event) => setIsPublic(event.target.checked)}
                      />
                      <span>
                        <strong className="block font-bold text-ink">Show my creator name in discovery</strong>
                        <span className="text-xs text-muted">Private by default. You can change this anytime in Profile.</span>
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setStepError(null);
                          setStep(1);
                        }}
                        className={`${ui.btnSecondary} shrink-0`}
                      >
                        <Icon name="back" size={16} />
                        Back
                      </button>
                      <div className="min-w-[12rem] flex-1">
                        <SubmitAuthButton label="Create account & verify email" pendingLabel="Creating account…" />
                      </div>
                    </div>
                  </>
                )}
              </form>

              <p className="mt-4 mb-0 text-xs leading-relaxed text-muted">
                By creating an account, you agree to our{" "}
                <Link className="font-bold text-accent underline underline-offset-2" href="/privacy">
                  Privacy Policy
                </Link>
                . We never ask for your social media passwords.
              </p>
            </div>
          )}
        </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-muted">
          <span>Protected by Supabase Auth</span>
          <Link className="font-bold text-muted no-underline hover:text-ink hover:underline" href="/data-deletion">
            Data controls
          </Link>
        </div>
      </div>
    </section>
  );
}
