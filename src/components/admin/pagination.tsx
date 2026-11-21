import Link from "next/link";

import { adminTr } from "@/lib/admin/tr";
import { cn } from "@/lib/utils";

/** Previous / next links that keep the current filters. Works without JavaScript. */
export async function Pagination({
  basePath,
  params,
  page,
  pageSize,
  total,
}: {
  basePath: string;
  params: Record<string, string | number | null | undefined>;
  page: number;
  pageSize: number;
  total: number;
}) {
  const tr = await adminTr();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (target: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== null && value !== undefined && value !== "") search.set(key, String(value));
    }
    if (target > 1) search.set("page", String(target));
    const query = search.toString();
    return query ? `${basePath}?${query}` : basePath;
  };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const link = (enabled: boolean) =>
    cn(
      "rounded-full border px-4 py-2 text-sm font-semibold",
      enabled ? "hover:bg-muted" : "pointer-events-none opacity-40",
    );

  return (
    <nav
      aria-label={tr("Pagination")}
      className="mt-5 flex flex-wrap items-center justify-between gap-3"
    >
      <p className="text-muted-foreground tabular text-sm">
        {from}–{to} {tr("of")} {total}
      </p>
      <div className="flex gap-2">
        <Link
          href={href(page - 1)}
          aria-disabled={page <= 1}
          tabIndex={page <= 1 ? -1 : undefined}
          className={link(page > 1)}
        >
          {tr("Previous")}
        </Link>
        <span className="tabular px-2 py-2 text-sm">
          {tr("Page")} {Math.min(page, pages)} {tr("of")} {pages}
        </span>
        <Link
          href={href(page + 1)}
          aria-disabled={page >= pages}
          tabIndex={page >= pages ? -1 : undefined}
          className={link(page < pages)}
        >
          {tr("Next")}
        </Link>
      </div>
    </nav>
  );
}
