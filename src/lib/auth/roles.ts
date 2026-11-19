/** Mirrors the `public.app_role` enum in the database. */
export const APP_ROLES = ["student", "staff", "admin"] as const;
export type AppRole = (typeof APP_ROLES)[number];

export type Portal = "public" | "student" | "admin";

const ROLE_RANK: Record<AppRole, number> = { student: 0, staff: 1, admin: 2 };

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === "string" && (APP_ROLES as readonly string[]).includes(value);
}

/** True when `role` is at least `minimum` (student < staff < admin). */
export function hasRole(role: AppRole | null | undefined, minimum: AppRole): boolean {
  return role != null && ROLE_RANK[role] >= ROLE_RANK[minimum];
}

/** Which portal a pathname belongs to. */
export function portalForPath(pathname: string): Portal {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return "admin";
  if (pathname === "/student" || pathname.startsWith("/student/")) return "student";
  return "public";
}

/**
 * Portal access rules.
 *   public  -> everyone
 *   student -> students only (staff use the admin portal; they have no student record)
 *   admin   -> staff and admins
 */
export function canAccessPortal(role: AppRole | null | undefined, portal: Portal): boolean {
  switch (portal) {
    case "public":
      return true;
    case "student":
      return role === "student";
    case "admin":
      return hasRole(role, "staff");
  }
}

/** Where a signed-in user lands. */
export function homePathForRole(role: AppRole): "/student" | "/admin" {
  return role === "student" ? "/student" : "/admin";
}

/**
 * Sanitises a post-login redirect target. Only same-site absolute paths are
 * allowed, which blocks open redirects such as `//evil.example`, `/..//evil.example`
 * or `https://...`.
 */
export function safeRedirectPath(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return fallback;
  }
  try {
    const parsed = new URL(next, "http://localhost");
    if (parsed.origin !== "http://localhost") return fallback;
    const path = parsed.pathname + parsed.search;
    // Normalising dot segments can turn "/..//evil.example" into "//evil.example",
    // which a browser treats as another host. Re-check the result (DEFECT-006).
    if (path.startsWith("//") || path.includes("\\")) return fallback;
    return path;
  } catch {
    return fallback;
  }
}
