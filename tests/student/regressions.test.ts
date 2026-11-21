import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import { summariseInvoices } from "@/lib/billing/summarise";
import { ROUTES } from "@/lib/routes";

/**
 * Regression checks for the Student LMS (Agent 03). They read source files, so
 * they catch the mistakes that tests of pure functions cannot: a page that
 * forgot its guard, a copy of another module's query, or billing errors being
 * turned back into "no fees".
 */

const ROOT = process.cwd();
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}
const rel = (file: string) => relative(ROOT, file).replaceAll("\\", "/");

const studentFiles = walk(join(ROOT, "src/app/student"));

describe("billing on the dashboard", () => {
  const dashboard = read("src/app/student/(portal)/page.tsx");

  it("reads invoices with the throwing loader, so a failure is never shown as 'no fees'", () => {
    expect(dashboard).toContain('from "@/lib/billing/data"');
    expect(dashboard).toContain("listMyInvoices");
    // getStudentBillingSummary() returns an empty summary when the read fails.
    expect(dashboard).not.toContain("getStudentBillingSummary");
  });

  it("shows an error message for a failed panel instead of an empty state", () => {
    expect(dashboard).toContain("settle(");
    expect(dashboard).toMatch(/!billing\s*\?\s*\(\s*failed/);
  });

  it("summarises the records the billing module returns", () => {
    const summary = summariseInvoices(
      [
        {
          id: "a",
          invoiceNo: 1,
          classId: "c",
          billingMonth: "2026-11-01",
          amountLkr: 2500,
          status: "unpaid",
        },
      ],
      new Date("2026-11-18T05:00:00Z"),
    );
    expect(summary).toMatchObject({
      outstandingCount: 1,
      outstandingTotalLkr: 2500,
      currentMonthStatus: "unpaid",
    });
  });
});

describe("no duplicate adapters", () => {
  it("has no student copy of the lesson or invoice queries", () => {
    expect(existsSync(join(ROOT, "src/lib/student/lessons.ts"))).toBe(false);
    for (const file of walk(join(ROOT, "src/lib/student")).filter((f) => !f.endsWith(".test.ts"))) {
      const source = readFileSync(file, "utf8");
      expect(source, rel(file)).not.toMatch(/\.from\(\s*["'](invoices|payments|lessons)["']/);
    }
  });

  it("takes lessons from Agent 05's service", () => {
    for (const page of ["page.tsx", "classes/page.tsx", "courses/[classId]/page.tsx"]) {
      expect(read(`src/app/student/(portal)/${page}`), page).toContain("listLessonsForClass");
    }
  });
});

describe("failed reads are never shown as empty", () => {
  it("student pages do not use getPublicClasses(), which returns [] when the read fails", () => {
    for (const file of studentFiles.filter(
      (f) => f.endsWith(".tsx") && !f.includes("/practice/"),
    )) {
      expect(readFileSync(file, "utf8"), rel(file)).not.toContain("getPublicClasses");
    }
  });

  it("the portal's own classes loader throws on a database error", () => {
    const source = read("src/lib/student/classes.ts");
    expect(source).toContain("if (error)");
    expect(source).toContain("throw new Error");
  });

  it("every student data loader throws instead of returning an empty list on error", () => {
    for (const file of ["notices.ts", "records.ts", "live.ts", "classes.ts", "data.ts"]) {
      const source = read(`src/lib/student/${file}`);
      expect(source, file).toMatch(/if \(error\) \{[\s\S]*?throw new Error/);
    }
  });
});

describe("touch targets", () => {
  it("action buttons in Student LMS pages are not the small 36 px size", () => {
    for (const page of ["notices/page.tsx", "live/page.tsx", "profile/page.tsx"]) {
      expect(read(`src/app/student/(portal)/${page}`), page).not.toContain('size="sm"');
    }
  });
});

describe("guards", () => {
  it("every student page checks the session or is another module's placeholder", () => {
    const pages = studentFiles.filter((f) => f.endsWith("page.tsx"));
    expect(pages.length).toBeGreaterThan(10);
    for (const page of pages) {
      expect(readFileSync(page, "utf8"), rel(page)).toMatch(
        /requireStudent\(|requirePortal\(|getOwnStudent\(|PlaceholderPage/,
      );
    }
  });

  it("every Student LMS server action checks the caller", () => {
    const actions = [
      "src/app/student/(portal)/notices/actions.ts",
      "src/app/student/(portal)/profile/actions.ts",
      "src/app/student/(portal)/courses/actions.ts",
      "src/app/student/onboarding/actions.ts",
    ];
    for (const file of actions) {
      const source = read(file);
      const exported = (source.match(/export async function/g) ?? []).length;
      const guarded = (
        source.match(/getSessionProfile\(|requireStudent\(|requirePortal\(|studentContext\(\)/g) ??
        []
      ).length;
      expect(exported, file).toBeGreaterThan(0);
      expect(guarded, file).toBeGreaterThanOrEqual(exported);
    }
  });

  it("student pages never use the service-role client", () => {
    for (const file of [...studentFiles, ...walk(join(ROOT, "src/lib/student"))]) {
      if (!/\.(ts|tsx)$/.test(file) || file.endsWith(".test.ts")) continue;
      expect(readFileSync(file, "utf8"), rel(file)).not.toMatch(/supabase\/admin|service_role/);
    }
  });
});

describe("navigation", () => {
  it("every student nav entry is live or belongs to another module and has a page", () => {
    const nav = ROUTES.filter((r) => r.portal === "student" && r.nav);
    expect(nav.length).toBeGreaterThan(8);
    for (const route of nav) {
      const page = join(
        ROOT,
        "src/app",
        route.path === "/student" ? "student/(portal)" : `student/(portal)${route.path.slice(8)}`,
        "page.tsx",
      );
      expect(existsSync(page), route.path).toBe(true);
    }
  });

  it("Student LMS routes are not left marked as placeholders", () => {
    for (const key of [
      "student.dashboard",
      "student.classes",
      "student.courses",
      "student.live",
      "student.results",
      "student.attendance",
      "student.notices",
      "student.profile",
    ]) {
      expect(ROUTES.find((r) => r.key === key)?.status, key).toBe("live");
    }
  });

  it("list pages have their own loading state; none sits above a notFound() page", () => {
    // A portal-wide loading.tsx makes notFound() answer 200 (Agent 01's soft-404 fix).
    expect(existsSync(join(ROOT, "src/app/student/(portal)/loading.tsx"))).toBe(false);
    for (const dir of ["attendance", "results", "live", "notices", "classes", "profile"]) {
      expect(existsSync(join(ROOT, `src/app/student/(portal)/${dir}/loading.tsx`)), dir).toBe(true);
    }
  });

  it("the portal has an error state", () => {
    expect(existsSync(join(ROOT, "src/app/student/(portal)/error.tsx"))).toBe(true);
  });
});
