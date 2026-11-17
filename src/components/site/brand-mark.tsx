import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * Wordmark. PLACEHOLDER for the real logo: when a logo file is supplied, swap
 * the glyph tile for next/image and keep the text for accessibility.
 */
export function BrandMark({
  name,
  subject,
  tone = "dark",
  className,
}: {
  name: string;
  subject: string;
  /** "light" = white text for the midnight surface. */
  tone?: "light" | "dark";
  className?: string;
}) {
  return (
    <Link href="/" className={cn("group flex items-center gap-3", className)}>
      <span
        aria-hidden
        className="from-royal to-sky font-math grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-xl font-bold text-white shadow-[0_6px_20px_-6px_rgb(37_99_235/0.8)] transition-transform duration-300 group-hover:-rotate-6"
      >
        ∑
      </span>
      <span className="leading-tight whitespace-nowrap">
        <span
          className={cn(
            "block text-[0.9375rem] font-bold",
            tone === "light" ? "text-white" : "text-foreground",
          )}
        >
          {name}
        </span>
        <span
          className={cn(
            "block text-xs font-medium",
            tone === "light" ? "text-sky" : "text-muted-foreground",
          )}
        >
          {subject}
        </span>
      </span>
    </Link>
  );
}
