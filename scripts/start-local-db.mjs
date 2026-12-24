import { spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

function readEnvFile(path) {
  if (!existsSync(path)) return {};
  const entries = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    entries[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return entries;
}

// Hosted project links cache remote image tags under supabase/.temp.
// Keep the local configuration separate and retain bind-mounted email templates.
const workdir = resolve(".local-supabase");
mkdirSync(workdir, { recursive: true, mode: 0o700 });
cpSync("supabase", join(workdir, "supabase"), {
  recursive: true,
  filter: (path) => ![".temp", ".branches"].includes(basename(path)),
});

const localEnv = { ...readEnvFile(resolve(".env")), ...readEnvFile(resolve(".env.local")) };
const hookSecret = process.env.SUPABASE_SEND_EMAIL_HOOK_SECRET || localEnv.SUPABASE_SEND_EMAIL_HOOK_SECRET;
if (hookSecret) {
  const hookUri =
    process.env.SUPABASE_SEND_EMAIL_HOOK_URI ||
    localEnv.SUPABASE_SEND_EMAIL_HOOK_URI ||
    "http://host.docker.internal:3000/api/auth/send-email";
  appendFileSync(
    join(workdir, "supabase", "config.toml"),
    `\n[auth.hook.send_email]\nenabled = true\nuri = ${JSON.stringify(hookUri)}\nsecrets = "env(SUPABASE_SEND_EMAIL_HOOK_SECRET)"\n`,
  );
}

const excluded = "realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor,mailpit";
const cliArgs = ["--workdir", workdir, "start", "--exclude", excluded, ...process.argv.slice(2)];
const localCli = resolve("node_modules", "supabase", "dist", "supabase.js");
const command = existsSync(localCli) ? process.execPath : "supabase";
const args = existsSync(localCli) ? [localCli, ...cliArgs] : cliArgs;
const result = spawnSync(command, args, {
  stdio: "inherit",
  shell: command === "supabase" && process.platform === "win32",
  env: hookSecret ? { ...process.env, SUPABASE_SEND_EMAIL_HOOK_SECRET: hookSecret } : process.env,
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
