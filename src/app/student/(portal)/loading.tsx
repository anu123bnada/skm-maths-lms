import { getI18n } from "@/i18n/server";

/** Shown while any student page is fetching its data. */
export default async function StudentLoading() {
  const { t } = await getI18n();
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{t.studentLms.state.loading}</span>
      <div className="bg-muted h-8 w-56 animate-pulse rounded-lg" />
      <div className="bg-muted mt-3 h-4 w-80 max-w-full animate-pulse rounded" />
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="bg-muted h-48 animate-pulse rounded-2xl" />
        <div className="bg-muted h-48 animate-pulse rounded-2xl" />
      </div>
    </div>
  );
}
