import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const dir = mkdtempSync(join(tmpdir(), "like-it-out-auth-test-"));
const project = `like-it-out-auth-${process.pid}`;
const app = `${project}-app`;
const provider = `${project}-provider`;
const hookRelay = `${project}-hook-relay`;
const dockerNetwork = `supabase_network_${project}`;
const kongHost = `supabase_kong_${project}`;
const internalAuthUrl = `http://${kongHost}:8000`;
const image = "like-it-out:auth-test";
const origin = "http://localhost:55400";
const authUrl = "http://127.0.0.1:55421";
const providerPort = 55425;
const hookSecret = "v1,whsec_" + randomBytes(32).toString("base64");
const providerKey = "auth-regression-test-key";
const authContainer = `supabase_auth_${project}`;
let localStackStarted = false;
const providerUrl = `http://127.0.0.1:${providerPort}`;
const providerHeaders = { "x-api-key": providerKey };

function run(program, args, quiet = false, env = process.env) {
  try {
    return execFileSync(program, args, {
      encoding: "utf8",
      stdio: quiet ? ["ignore", "pipe", "pipe"] : "inherit",
      env,
    });
  } catch (error) {
    // CLI status output and app environment may contain credentials.
    throw new Error(`${program} ${args[0]} failed (exit ${error.status ?? "unknown"})`);
  }
}

function cli(...args) {
  return run("supabase", ["--workdir", dir, ...args], true, {
    ...process.env,
    SUPABASE_SEND_EMAIL_HOOK_SECRET: hookSecret,
  });
}

async function ready(url, headers) {
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch {
      // The process can be listening before Auth is ready.
    }
    await delay(400);
  }
  throw new Error("Local test service did not become ready");
}

function cookieHeader(jar) {
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}

function applyCookies(response, jar) {
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(";", 1)[0];
    const separator = pair.indexOf("=");
    const name = pair.slice(0, separator);
    const value = pair.slice(separator + 1);
    if (!value || /;\s*Max-Age=0(?:;|$)/i.test(cookie)) jar.delete(name);
    else jar.set(name, value);
  }
}

async function request(path, jar = new Map(), init = {}) {
  const response = await fetch(new URL(path, origin), {
    ...init,
    headers: { origin, cookie: cookieHeader(jar), ...init.headers },
    redirect: "manual",
    signal: AbortSignal.timeout(45000),
  });
  applyCookies(response, jar);
  return response;
}

function redirectTarget(response) {
  return new URL(response.headers.get("location") ?? "/", origin);
}

function getAction(html) {
  const action = html.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
  assert.ok(action, "The form includes a server action");
  return action;
}

async function submit(path, action, jar, values = {}) {
  const form = new FormData();
  form.set(action, "");
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  return request(path, jar, { method: "POST", body: form });
}

async function providerState() {
  const response = await fetch(providerUrl + "/test/state", { headers: providerHeaders, signal: AbortSignal.timeout(3000) });
  assert.equal(response.status, 200);
  return response.json();
}

async function setResendRejection(enabled) {
  const response = await fetch(providerUrl + `/test/reject-resend?enabled=${enabled}`, {
    method: "POST",
    headers: providerHeaders,
    signal: AbortSignal.timeout(3000),
  });
  assert.equal(response.status, 204);
}

async function capturedLink(email, type) {
  const { accepted } = await providerState();
  const mail = accepted.findLast(msg => msg.to === email);
  assert.ok(mail, "The provider accepted an email for the test account");
  const link = new URL(mail.variables.ConfirmationURL);
  assert.equal(link.origin, internalAuthUrl);
  assert.equal(link.pathname, "/auth/v1/verify");
  assert.equal(link.searchParams.get("type"), type);
  return new URL(link.pathname + link.search, authUrl);
}

async function followLink(link, jar) {
  const confirm = await fetch(link, { redirect: "manual" });
  const callback = redirectTarget(confirm);
  assert.equal(callback.origin, origin);
  assert.equal(callback.pathname, "/auth/callback");
  return request(callback, jar);
}

async function followMagicLink(email, jar) {
  return followLink(await capturedLink(email, "magiclink"), jar);
}

function startApp() {
  run("docker", ["run", "-d", "--name", app, "--network", dockerNetwork, "-p", "127.0.0.1:55400:55400",
    "--env-file", join(dir, "app.env"), image], true);
}

function startProvider() {
  const fixture = join(dir, "supermailbox.mjs");
  cpSync("scripts/fixtures/supermailbox.mjs", fixture);
  run("docker", ["run", "-d", "--name", provider, "--network", dockerNetwork,
    "-p", `127.0.0.1:${providerPort}:${providerPort}`, "--entrypoint", "node",
    "--env", `PORT=${providerPort}`, "--env", `TEST_PROVIDER_KEY=${providerKey}`,
    "-v", `${fixture}:/tmp/supermailbox.mjs:ro`, image, "/tmp/supermailbox.mjs"], true);
}

function startHookRelay() {
  // GoTrue accepts plain HTTP hooks on loopback. Share its network namespace
  // and forward to the app without changing Auth or publishing another port.
  const forward = `
    const { createServer, connect } = require("node:net");
    createServer(client => {
      const app = connect(55400, ${JSON.stringify(app)});
      client.on("error", () => app.destroy());
      app.on("error", () => client.destroy());
      client.pipe(app).pipe(client);
    }).listen(55400, "127.0.0.1");
  `;
  run("docker", ["run", "-d", "--name", hookRelay, "--network", `container:${authContainer}`,
    "--entrypoint", "node", image, "-e", forward], true);
}

async function assertMember(jar, expectedId) {
  const response = await request("/api/v1/me", jar);
  assert.equal(response.status, 200, "The session authorizes the account endpoint");
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  const member = await response.json();
  assert.ok(member.id);
  if (expectedId) assert.equal(member.id, expectedId);
  return member.id;
}

try {
  run("docker", ["build", "-t", image, "."]);
  cpSync("supabase", join(dir, "supabase"), {
    recursive: true,
    filter: (path) => !/\/(\.temp|\.branches)$/.test(path),
  });
  const configFile = join(dir, "supabase", "config.toml");
  const localConfig = readFileSync(configFile, "utf8")
    .replace(/project_id = ".*"/, `project_id = "${project}"`)
    .replaceAll("54320", "55420").replaceAll("54321", "55421")
    .replaceAll("54322", "55422")
    .replaceAll("localhost:3000", "localhost:55400")
    // A test-only short lifetime enters the SDK refresh window in ~30 seconds.
    .replace("[auth]\n", "[auth]\njwt_expiry = 120\n")
    .replace("[auth.email]\n", "[auth.email]\nmax_frequency = \"10s\"\n") +
    `\n[auth.hook.send_email]\nenabled = true\nuri = "http://127.0.0.1:55400/api/auth/send-email"\nsecrets = "env(SUPABASE_SEND_EMAIL_HOOK_SECRET)"\n`;
  writeFileSync(configFile, localConfig);
  localStackStarted = true;
  cli("start", "--exclude", "realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor,mailpit");
  const status = JSON.parse(cli("status", "-o", "json"));
  const key = status.PUBLISHABLE_KEY;
  assert.ok(key, "The disposable stack supplied a publishable key");
  writeFileSync(join(dir, "app.env"), [
    `SUPABASE_URL=${internalAuthUrl}`,
    `SUPABASE_PUBLISHABLE_KEY=${key}`,
    `APP_ORIGIN=${origin}`,
    "APP_INVITE_ONLY=false",
    "HOSTNAME=0.0.0.0",
    "PORT=55400",
    "MAIL_ON=true",
    `SUPABASE_SEND_EMAIL_HOOK_SECRET=${hookSecret}`,
    `SUPERMAILBOX_BASE_URL=http://${provider}:${providerPort}`,
    `SUPERMAILBOX_API_KEY=${providerKey}`,
    "SUPERMAILBOX_MODE=transactional",
    "SUPERMAILBOX_AUTH_TEMPLATE_KEY=test-verification",
    "SUPERMAILBOX_MAGIC_LINK_TEMPLATE_KEY=test-magic-link",
    "SUPERMAILBOX_RECOVERY_TEMPLATE_KEY=test-recovery",
  ].join("\n"), { mode: 0o600 });

  startProvider();
  await ready(providerUrl + "/test/state", providerHeaders);
  startApp();
  await ready(origin + "/sign-in");
  startHookRelay();

  const aliasUrl = "http://127.0.0.1:55400/sign-in";
  const alias = await request(aliasUrl, new Map(), { headers: { accept: "text/html" } });
  assert.equal(alias.status, 307);
  const aliasLocation = alias.headers.get("location");
  assert.ok(aliasLocation);
  assert.equal(new URL(aliasLocation, aliasUrl).href, `${origin}/sign-in`, "Loopback aliases use the same cookie host");
  assert.equal((await request("/api/v1/me")).status, 401);
  const internalUrl = "http://127.0.0.1:55400/api/v1/me";
  const internalHeaders = { accept: "text/x-component", rsc: "1" };
  let internalRequest = await request(internalUrl, new Map(), { headers: internalHeaders });
  if (internalRequest.status === 307) {
    // Next may redirect once to attach its RSC cache-busting query parameter.
    const target = new URL(internalRequest.headers.get("location"), internalUrl);
    assert.equal(target.origin, new URL(internalUrl).origin, "Flight redirects stay on the internal origin");
    internalRequest = await request(target, new Map(), { headers: internalHeaders });
  }
  assert.equal(internalRequest.status, 401, "Internal Flight requests skip the loopback browser redirect");

  const signupAction = getAction(await request("/sign-up").then(response => response.text()));
  const signin = getAction(await request("/sign-in").then(response => response.text()));
  const signupEmail = "signup-regression@example.test";
  const signupPassword = "Synthetic-password-123!";
  const signupFields = {
    origin_path: "/sign-up",
    mode: "signup",
    password: signupPassword,
    confirm_password: signupPassword,
    display_name: "Verification Test",
    phone_number: "+910000000000",
    niche: "education",
    language: "en",
  };
  const created = await submit("/sign-up", signupAction, new Map(), { ...signupFields, email: signupEmail });
  assert.equal(redirectTarget(created).searchParams.get("status"), "verify-sent");
  const signupState = await providerState();
  const signupAttempts = signupState.attempts.filter(mail => mail.to === signupEmail);
  assert.equal(signupAttempts.length, 2, "One quick retry follows a transient provider failure");
  assert.ok(signupAttempts[0].idempotencyKey.startsWith("supabase-auth-"));
  assert.equal(signupAttempts[0].idempotencyKey, signupAttempts[1].idempotencyKey);
  assert.equal(signupState.accepted.find(mail => mail.to === signupEmail)?.templateKey, "test-verification");
  const passwordFields = { email: signupEmail, password: signupPassword, auth_method: "password" };
  const unverified = await submit("/sign-in", signin, new Map(), passwordFields);
  assert.equal(redirectTarget(unverified).searchParams.get("status"), "unverified");

  const resendFields = { email: signupEmail, mode: "resend" };
  const earlyResend = await submit("/sign-in", signin, new Map(), resendFields);
  assert.equal(redirectTarget(earlyResend).searchParams.get("status"), "verify-throttled");
  const earlyResendPage = await request(redirectTarget(earlyResend)).then(response => response.text());
  assert.match(earlyResendPage, /name="mode" value="resend"/);

  const rejected = await submit("/sign-up", signupAction, new Map(), {
    ...signupFields,
    email: "rejected-provider@example.test",
  });
  assert.equal(redirectTarget(rejected).searchParams.get("status"), "email-unavailable");
  const slow = await submit("/sign-up", signupAction, new Map(), {
    ...signupFields,
    email: "slow-provider@example.test",
  });
  assert.equal(redirectTarget(slow).searchParams.get("status"), "email-unavailable");
  const failureState = await providerState();
  assert.equal(failureState.attempts.filter(mail => mail.to === "rejected-provider@example.test").length, 1);
  assert.equal(failureState.attempts.filter(mail => mail.to === "slow-provider@example.test").length, 1);
  assert.equal(failureState.accepted.filter(mail => /^(rejected|slow)-provider@/.test(mail.to)).length, 0);

  await delay(5500);
  await setResendRejection(true);
  const failedResend = await submit("/sign-in", signin, new Map(), resendFields);
  assert.equal(redirectTarget(failedResend).searchParams.get("status"), "verify-resend-failed");
  const failedResendPage = await request(redirectTarget(failedResend)).then(response => response.text());
  assert.match(failedResendPage, /name="mode" value="resend"/);

  await setResendRejection(false);
  const signupJar = new Map();
  const resent = await submit("/sign-in", signin, signupJar, resendFields);
  assert.equal(redirectTarget(resent).searchParams.get("status"), "verify-resent");
  const verificationLink = await capturedLink(signupEmail, "signup");
  const signupCallback = await followLink(verificationLink, signupJar);
  assert.equal(redirectTarget(signupCallback).pathname, "/dashboard", "The resent email verifies the account in the requesting browser");
  const signupId = await assertMember(signupJar);

  const passwordJar = new Map();
  assert.equal(redirectTarget(await submit("/sign-in", signin, passwordJar, passwordFields)).pathname, "/dashboard");
  await assertMember(passwordJar, signupId);
  const signupWallet = await request("/api/v1/wallet", signupJar).then(response => response.json());
  assert.equal(signupWallet.available, 100);
  console.log("Password signup, email verification and resend, provider retry and failure handling, and welcome credit passed.");

  const jar = new Map();
  const email = "session-regression@example.test";
  const first = await submit("/sign-in", signin, jar, { email });
  assert.equal(redirectTarget(first).searchParams.get("status"), "sent");
  const duplicate = await submit("/sign-in", signin, jar, { email });
  assert.equal(redirectTarget(duplicate).searchParams.get("status"), "throttled");

  // Supabase sends a signup confirmation for the first OTP request on a new email.
  const callback = await followLink(await capturedLink(email, "signup"), jar);
  assert.equal(redirectTarget(callback).pathname, "/dashboard", "The original link works after a rejected resend");
  const sessionCookies = callback.headers.getSetCookie().filter(c => c.startsWith(`sb-${kongHost}-auth-token`));
  assert.ok(sessionCookies.length);
  assert.ok(sessionCookies.every(c => /;\s*HttpOnly/i.test(c) && /;\s*SameSite=Lax/i.test(c)));
  const id = await assertMember(jar);
  assert.equal(redirectTarget(await request("/sign-in", jar)).pathname, "/dashboard");

  assert.equal((await request("/api/v1/posts")).status, 401);
  const posts = await request("/api/v1/posts?platform=youtube&language=en", jar);
  assert.equal(posts.status, 200);
  assert.deepEqual(await posts.json(), { posts: [], next_cursor: null });
  assert.equal((await request("/api/v1/posts?cursor=invalid", jar)).status, 422);
  const profile = { display_name: "Local QA Creator", niche: "education", language: "en", is_public: false };
  const profileRequest = {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(profile),
  };
  assert.equal((await request("/api/v1/me/profile", jar, {
    ...profileRequest, headers: { ...profileRequest.headers, origin: "https://elsewhere.example" },
  })).status, 403);
  const profileSave = await request("/api/v1/me/profile", jar, profileRequest);
  assert.equal(profileSave.status, 200);
  assert.deepEqual(await profileSave.json(), profile);
  const profileEdit = { ...profile, display_name: "Updated QA Creator" };
  const updated = await request("/api/v1/me/profile", jar, { ...profileRequest, body: JSON.stringify(profileEdit) });
  assert.equal(updated.status, 200);
  assert.deepEqual(await updated.json(), profileEdit);

  console.log("Magic link, resend handling, cookie flags, canonical host and pilot APIs passed.");
  await delay(32000);
  const firstTab = new Map(jar);
  const secondTab = new Map(jar);
  const [a, b] = await Promise.all([request("/api/v1/me", firstTab), request("/api/v1/wallet", secondTab)]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.ok(a.headers.getSetCookie().length || b.headers.getSetCookie().length, "The refreshed session was written back to the client");
  const activeJar = a.headers.getSetCookie().length ? firstTab : secondTab;
  await assertMember(activeJar, id);
  console.log("Parallel session refresh passed.");

  run("docker", ["restart", "-t", "2", app], true);
  await ready(origin + "/");
  await assertMember(activeJar, id);
  console.log("Application container restart preserved the session.");
  run("docker", ["rm", "-f", hookRelay], true);
  run("docker", ["stop", "-t", "2", authContainer], true);
  const unavailable = await request("/api/v1/me", activeJar);
  assert.equal(unavailable.status, 503, "An Auth outage is a retryable failure");
  assert.equal(unavailable.headers.getSetCookie().length, 0, "The outage did not clear the session");
  const errorPage = await request("/dashboard", activeJar);
  assert.equal(errorPage.status, 200, "Auth outage does not redirect to sign-in");
  assert.match(await errorPage.text(), /temporarily unavailable/);

  console.log("Auth outage kept the session cookie and rendered a retry state.");
  run("docker", ["start", authContainer], true);
  await ready(authUrl + "/auth/v1/settings", { apikey: key });
  startHookRelay();
  await assertMember(activeJar, id);

  const independent = new Map();
  const requested = await submit("/sign-in", signin, independent, { email });
  assert.equal(redirectTarget(requested).searchParams.get("status"), "sent");
  assert.equal(redirectTarget(await followMagicLink(email, independent)).pathname, "/dashboard");
  await assertMember(independent, id);

  const dashboard = await request("/dashboard", activeJar);
  const logout = await submit("/dashboard", getAction(await dashboard.text()), activeJar);
  assert.equal(redirectTarget(logout).searchParams.get("status"), "signed-out");
  assert.equal((await request("/api/v1/me", activeJar)).status, 401);
  assert.equal(redirectTarget(await request("/wallet", activeJar)).pathname, "/sign-in");
  await assertMember(independent, id);
  console.log("Parallel refresh, app restart, Auth outage/restart, and browser-local sign-out passed.");

  const listingForm = getAction(await request("/listings", independent).then(r => r.text()));
  async function publish(number, jar, publish = "active") {
    const response = await submit("/listings", listingForm, jar, {
      title: `Publish fee test ${number}`,
      url: `https://youtu.be/publishFee${number}`,
      niche: "education",
      language: "en",
      publish,
    });
    return redirectTarget(response).searchParams.get("status");
  }

  assert.equal(await publish(0, independent, "draft"), "draft");
  assert.equal((await request("/api/v1/wallet", independent).then(r => r.json())).available, 100);
  for (const number of [1, 2, 3]) assert.equal(await publish(number, independent), "published");
  assert.equal((await request("/api/v1/wallet", independent).then(r => r.json())).available, 25);
  const outcomes = await Promise.all([publish(4, new Map(independent)), publish(5, new Map(independent))]);
  assert.deepEqual(outcomes.sort(), ["insufficient", "published"], "Parallel publishes cannot both spend the same 25 coins");
  assert.equal((await request("/api/v1/wallet", independent).then(r => r.json())).available, 0);
  const { transactions } = await request("/api/v1/wallet/transactions", independent).then(r => r.json());
  const fees = transactions.filter(t => t.kind === "campaign_publish_fee");
  assert.equal(fees.length, 4);
  assert.ok(fees.every(t => t.amount === -25));
  console.log("Publication fee, free drafts, wallet history and concurrent spend protection passed.");
} catch (error) {
  const appLogs = spawnSync("docker", ["logs", "--tail", "30", app], { encoding: "utf8" });
  const authLogs = spawnSync("docker", ["logs", "--tail", "30", authContainer], { encoding: "utf8" });
  const diagnostics = [appLogs, authLogs].flatMap(log => `${log.stdout ?? ""}\n${log.stderr ?? ""}`.match(
      /supermailbox_(?:rejected|timeout|unreachable)|email_hook_unconfigured|incomplete_email_event|invalid_webhook_signature|hook_timeout(?:_after_retry)?|connection refused|no such host|context deadline exceeded|bad webhook|unexpected_failure|invalid hook/gi,
    ) ?? []);
  const state = await providerState().catch(() => null);
  console.error("Auth test diagnostics", { providerAttempts: state?.attempts.length, events: [...new Set(diagnostics)] });
  throw error;
} finally {
  for (const container of [hookRelay, app, provider]) {
    try { run("docker", ["rm", "-f", container], true); } catch { /* Test container may not have started. */ }
  }
  if (localStackStarted) {
    cli("stop", "--project-id", project, "--no-backup");
  }
  rmSync(dir, { recursive: true, force: true });
}
