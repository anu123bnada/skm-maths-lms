// Pre-deploy environment audit. Prints names and pass/fail only, never values.
//
//   node --env-file=.env.production.local scripts/deploy-check-env.mjs --target production
//
// Use --target preview or staging for those environments. Exit code 1 if anything required is
// missing or unsafe. Never commit the env file you pass in.
const idx = process.argv.indexOf("--target");
const target = idx > 0 ? process.argv[idx + 1] : "production";
const arg = (n) =>
  process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : undefined;
// --expect-ref <ref>: the project ref this environment MUST point at.
// --not-ref <ref>: a ref it must NOT point at (use the staging ref for production).
const expectRef = arg("--expect-ref");
const notRef = arg("--not-ref");
const env = process.env;
const problems = [];
const ok = (m) => console.log(`PASS  ${m}`);
const bad = (m) => {
  problems.push(m);
  console.log(`FAIL  ${m}`);
};

for (const name of [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SITE_URL",
  "SUPABASE_SECRET_KEY",
]) {
  if (env[name]?.trim()) ok(`${name} is set`);
  else bad(`${name} is missing`);
}

const site = env.NEXT_PUBLIC_SITE_URL?.trim();
if (site) {
  if (!URL.canParse(site)) bad("NEXT_PUBLIC_SITE_URL is not a valid URL");
  else {
    const u = new URL(site);
    if (site.endsWith("/")) bad("NEXT_PUBLIC_SITE_URL must not end with a slash");
    if (target === "production") {
      if (u.protocol === "https:") ok("site URL uses https");
      else bad("production site URL must be https");
      if (/localhost|vercel\.app/.test(u.hostname))
        bad("production site URL must be the custom domain");
      else ok("site URL is a custom domain");
    }
  }
}

const supa = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
if (supa && URL.canParse(supa)) {
  const u = new URL(supa);
  if (u.pathname !== "/")
    bad("NEXT_PUBLIC_SUPABASE_URL must be the bare project origin (no /rest/v1/)");
  const ref = u.hostname.split(".")[0];
  if (expectRef) {
    if (ref === expectRef) ok("Supabase project ref matches the expected ref");
    else bad("NEXT_PUBLIC_SUPABASE_URL points at a different project than --expect-ref");
  }
  if (notRef && ref === notRef)
    bad("NEXT_PUBLIC_SUPABASE_URL points at the forbidden project ref (staging?)");
  if (target === "production" && /127\.0\.0\.1|localhost/.test(u.hostname))
    bad("production points at a local Supabase");
}
const secret = env.SUPABASE_SECRET_KEY;
if (secret) {
  if (secret === env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
    bad("secret key equals the publishable key");
  if (!/^sb_secret_|^eyJ/.test(secret)) bad("SUPABASE_SECRET_KEY has an unexpected format");
}
for (const name of Object.keys(env)) {
  if (/^NEXT_PUBLIC_.*(SECRET|SERVICE_ROLE|PASSWORD)/i.test(name))
    bad(`${name}: secrets must never use the NEXT_PUBLIC_ prefix`);
}

console.log(
  problems.length
    ? `\n${problems.length} problem(s). Do not deploy.`
    : "\nEnvironment looks correct.",
);
process.exit(problems.length ? 1 : 0);
