// Fails if a server-only secret reached the browser bundle.
//
//   SUPABASE_SECRET_KEY=<value> node scripts/deploy-secret-scan.mjs
//
// Run after `npm run build`. Scans .next/static (the only build folder served to browsers) for
// the secret key value and for strings shaped like a Supabase secret key.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = ".next/static";
const secret = process.env.SUPABASE_SECRET_KEY?.trim();
const patterns = [/sb_secret_[A-Za-z0-9_-]{8,}/];
let files = 0;
const hits = [];

function scan(path) {
  files++;
  const text = readFileSync(path, "utf8");
  if (secret && secret.length >= 8 && text.includes(secret)) hits.push(`${path}: secret key value`);
  for (const p of patterns) if (p.test(text)) hits.push(`${path}: matches ${p}`);
}

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(js|css|html|json|map|txt)$/.test(name)) scan(path);
  }
}

try {
  walk(root);
} catch {
  console.error(`Cannot read ${root}. Run "npm run build" first.`);
  process.exit(2);
}
if (hits.length) {
  console.error("SECRET LEAK in browser bundle:\n" + hits.join("\n"));
  process.exit(1);
}
console.log(`OK: scanned ${files} browser files, no server secret found.`);
