// Creates a page.tsx for every route in src/lib/routes.ts whose status is
// "placeholder" and that has no page yet. Existing files are never overwritten,
// so it is safe to re-run after adding routes:
//   node scripts/generate-placeholder-pages.mjs
// Imports the TypeScript registry directly (Node >= 22.18 strips types natively).
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { ROUTES } from "../src/lib/routes.ts";

let created = 0;
for (const route of ROUTES) {
  if (route.status !== "placeholder") continue;

  // Route groups add no URL segment: public pages live in (public), signed-in
  // student pages (all but onboarding) in student/(portal).
  const segment =
    route.portal === "public"
      ? join("(public)", route.path)
      : route.portal === "student" && route.path !== "/student/onboarding"
        ? route.path.replace(/^\/student/, "/student/(portal)")
        : route.path;
  const file = join("src", "app", segment, "page.tsx");
  if (existsSync(file)) continue;

  const adminOnly = route.minRole === "admin";
  const lines = [
    `import type { Metadata } from "next";`,
    ``,
    `import { PlaceholderPage } from "@/components/site/placeholder-page";`,
    adminOnly ? `import { requireAdmin } from "@/lib/auth/session";` : null,
    ``,
    `export const metadata: Metadata = { title: ${JSON.stringify(route.label.en)} };`,
    ``,
    `// Not implemented yet. See docs/architecture.md for the planned behaviour.`,
    adminOnly ? `export default async function Page() {` : `export default function Page() {`,
    adminOnly ? `  await requireAdmin();` : null,
    `  return <PlaceholderPage routeKey=${JSON.stringify(route.key)} />;`,
    `}`,
    ``,
  ].filter((line) => line !== null);

  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, lines.join("\n"));
  created += 1;
  console.log("created", file);
}
console.log(`${created} page(s) created`);
