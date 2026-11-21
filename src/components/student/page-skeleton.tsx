import { getI18n } from "@/i18n/server";

/**
 * Loading state for a student page. Used from per-route `loading.tsx` files
 * only: a portal-wide loading boundary would make `notFound()` pages answer
 * 200 (see tests/security/not-found-status.test.ts), so pages that can be
 * not found (class, lesson, receipt, practice attempt) must not get one.
 */
export async function PageSkeleton() {
  const { t } = await getI18n();
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{t.studentLms.state.loading}</span>
      <div className="bg-muted h-8 w-56 max-w-full animate-pulse rounded-lg" />
      <div className="bg-muted mt-3 h-4 w-80 max-w-full animate-pulse rounded" />
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="bg-muted h-48 animate-pulse rounded-2xl" />
        <div className="bg-muted h-48 animate-pulse rounded-2xl" />
      </div>
    </div>
  );
}
