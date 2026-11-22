import Link from "next/link";

import { adminTr } from "@/lib/admin/tr";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/admin/practice", label: "Overview, topics and papers", key: "overview" },
  { href: "/admin/practice/questions", label: "Questions", key: "questions" },
  { href: "/admin/practice/marking", label: "Marking and results", key: "marking" },
] as const;

export async function PracticeAdminNav({ current }: { current: (typeof LINKS)[number]["key"] }) {
  const tr = await adminTr();
  return (
    <nav aria-label={tr("Practice Hub sections")} className="mb-8 flex flex-wrap gap-2">
      {LINKS.map((link) => (
        <Link
          key={link.key}
          href={link.href}
          aria-current={link.key === current ? "page" : undefined}
          className={cn(
            "rounded-full border px-4 py-2 text-sm font-semibold",
            link.key === current
              ? "bg-primary text-primary-foreground border-primary"
              : "bg-card hover:bg-muted",
          )}
        >
          {tr(link.label)}
        </Link>
      ))}
    </nav>
  );
}
