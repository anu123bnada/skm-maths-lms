// Post-deploy smoke test against a deployed URL. Read-only, needs no credentials.
//
//   node scripts/deploy-smoke.mjs https://www.example.lk [--expect-commit abc1234]
//
// Checks HTTPS, /api/health (liveness and deep), the public pages, that portals redirect
// signed-out visitors to /login, security headers, robots and sitemap, and that no server
// secret pattern appears in served HTML. Exit code 1 on any failure.
const base = process.argv[2]?.replace(/\/$/, "");
if (!base || !URL.canParse(base)) {
  console.error("Usage: node scripts/deploy-smoke.mjs <https://site> [--expect-commit <sha>]");
  process.exit(2);
}
const expectIdx = process.argv.indexOf("--expect-commit");
const expectCommit = expectIdx > 0 ? process.argv[expectIdx + 1] : null;
const isLocal = /^(localhost|127\.0\.0\.1)$/.test(new URL(base).hostname);

const results = [];
const must = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
async function check(name, fn) {
  try {
    await fn();
    results.push(["PASS", name]);
  } catch (e) {
    results.push(["FAIL", `${name}: ${e.message}`]);
  }
}
const get = (path) =>
  fetch(base + path, { redirect: "manual", signal: AbortSignal.timeout(15_000) });

await check("served over HTTPS", async () =>
  must(isLocal || base.startsWith("https://"), "base URL is not https"),
);

if (!isLocal && base.startsWith("https://")) {
  await check("http redirects to https", async () => {
    const res = await fetch(base.replace("https://", "http://") + "/", {
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });
    must([301, 302, 307, 308].includes(res.status), `status ${res.status}`);
    must(res.headers.get("location")?.startsWith("https://"), "does not redirect to https");
  });
}

await check("/api/health liveness", async () => {
  const res = await get("/api/health");
  must(res.status === 200, `status ${res.status}`);
  const body = await res.json();
  must(body.status === "ok", "status not ok");
  if (expectCommit) must(body.commit === expectCommit.slice(0, 7), `live commit is ${body.commit}`);
});
await check("/api/health?deep=1 (Supabase reachable, secret key configured)", async () => {
  const res = await get("/api/health?deep=1");
  const body = await res.json();
  must(res.status === 200, `status ${res.status}: ${JSON.stringify(body.checks)}`);
});

for (const path of [
  "/",
  "/about",
  "/classes",
  "/timetable",
  "/results",
  "/resources",
  "/contact",
  "/faq",
  "/gallery",
  "/login",
]) {
  await check(`public page ${path}`, async () => {
    const res = await get(path);
    must(res.status === 200, `status ${res.status}`);
    const html = await res.text();
    must(!/sb_secret_[A-Za-z0-9_-]{8,}/.test(html), "secret-shaped string in HTML");
    must(!/PLACEHOLDER/.test(html), "page still shows PLACEHOLDER content");
  });
}

for (const path of ["/student", "/admin"]) {
  await check(`${path} sends signed-out visitors to /login`, async () => {
    const res = await get(path);
    must([302, 303, 307, 308].includes(res.status), `status ${res.status}`);
    must(
      new URL(res.headers.get("location") ?? "", base).pathname === "/login",
      "not sent to /login",
    );
  });
}

await check("security headers", async () => {
  const h = (await get("/")).headers;
  must(h.get("x-content-type-options") === "nosniff", "X-Content-Type-Options");
  must(h.get("x-frame-options") === "DENY", "X-Frame-Options");
  must(h.get("referrer-policy"), "Referrer-Policy");
  const csp = h.get("content-security-policy") ?? "";
  must(csp.includes("frame-ancestors 'none'"), "Content-Security-Policy missing or weak");
  must(!csp.includes("'unsafe-eval'"), "CSP allows unsafe-eval (dev build deployed?)");
  must(!csp.includes("ws:"), "CSP allows websockets (dev build deployed?)");
  must(!h.get("x-powered-by"), "X-Powered-By is exposed");
  if (!isLocal) must(h.get("strict-transport-security"), "Strict-Transport-Security");
});
await check("unknown page returns 404", async () => {
  const res = await get("/this-page-does-not-exist-smoke");
  must(res.status === 404, `status ${res.status}`);
});
await check("robots.txt hides the portals", async () => {
  const t = await (await get("/robots.txt")).text();
  must(/Disallow: \/admin/.test(t) && /Disallow: \/student/.test(t), "portals not disallowed");
  if (!isLocal)
    must(!t.includes("localhost"), "points at localhost: NEXT_PUBLIC_SITE_URL is wrong");
  // Production must be indexable; Vercel adds noindex to preview deployments itself.
  if (process.argv.includes("--production")) {
    must((!/^Disallow: /s * $) / m.test(t), "robots.txt blocks the whole site");
    const home = await get("/");
    must(
      !/noindex/i.test(home.headers.get("x-robots-tag") ?? ""),
      "X-Robots-Tag noindex on production",
    );
  }
});
await check("sitemap.xml", async () => {
  const res = await get("/sitemap.xml");
  must(res.status === 200, `status ${res.status}`);
  if (!isLocal) must(!(await res.text()).includes("localhost"), "points at localhost");
});
await check("auth callback does not 5xx without a code", async () => {
  const res = await get("/auth/callback");
  must(res.status < 500, `status ${res.status}`);
});

for (const [s, m] of results) console.log(`${s}  ${m}`);
const failed = results.filter(([s]) => s === "FAIL").length;
console.log(`\n${results.length - failed}/${results.length} passed.`);
process.exit(failed ? 1 : 0);
