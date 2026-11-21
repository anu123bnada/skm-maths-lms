import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { adminTr } from "@/lib/admin/tr";
import { cn } from "@/lib/utils";

export async function AdminHeader({
  title,
  description,
  back,
  actions,
}: {
  title: string;
  description?: string;
  back?: { href: string; label: string };
  actions?: ReactNode;
}) {
  const tr = await adminTr();
  return (
    <div className="mb-8">
      {back && (
        <Link
          href={back.href}
          className="text-muted-foreground hover:text-foreground mb-3 inline-flex items-center gap-1.5 text-sm font-medium"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {tr(back.label)}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-extrabold">{tr(title)}</h1>
          {description && <p className="text-muted-foreground mt-1.5">{tr(description)}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export async function Panel({
  title,
  description,
  id,
  children,
  className,
}: {
  title?: string;
  description?: string;
  id?: string;
  children: ReactNode;
  className?: string;
}) {
  const tr = await adminTr();
  return (
    <section id={id} className={cn("bg-card shadow-card rounded-2xl border p-5 sm:p-6", className)}>
      {title && <h2 className="text-lg font-bold">{tr(title)}</h2>}
      {description && <p className="text-muted-foreground mt-1 text-sm">{tr(description)}</p>}
      <div className={cn(title || description ? "mt-5" : undefined)}>{children}</div>
    </section>
  );
}

const STATUS_STYLES: Record<string, string> = {
  published: "bg-success/12 text-success",
  live: "bg-success/12 text-success",
  active: "bg-success/12 text-success",
  handled: "bg-muted text-muted-foreground",
  draft: "bg-warning/15 text-warning",
  hidden: "bg-warning/15 text-warning",
  new: "bg-primary/10 text-primary",
  archived: "bg-muted text-muted-foreground",
  inactive: "bg-muted text-muted-foreground",
};

export async function StatusBadge({ status, label }: { status: string; label?: string }) {
  const tr = await adminTr();
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap capitalize",
        STATUS_STYLES[status] ?? "bg-muted text-muted-foreground",
      )}
    >
      {tr(label ?? status)}
    </span>
  );
}

export async function EmptyNote({ children }: { children: ReactNode }) {
  const tr = await adminTr();
  return (
    <p className="text-muted-foreground rounded-xl border border-dashed px-4 py-8 text-center text-sm">
      {typeof children === "string" ? tr(children) : children}
    </p>
  );
}

/** Two columns from `sm` up: English on the left, Sinhala on the right. */
export function Pair({ children }: { children: ReactNode }) {
  return <div className="grid gap-5 sm:grid-cols-2">{children}</div>;
}

export const DAY_OPTIONS = [
  { value: "1", label: "Monday" },
  { value: "2", label: "Tuesday" },
  { value: "3", label: "Wednesday" },
  { value: "4", label: "Thursday" },
  { value: "5", label: "Friday" },
  { value: "6", label: "Saturday" },
  { value: "0", label: "Sunday" },
] as const;

export const DAY_LABEL: Record<number, string> = Object.fromEntries(
  DAY_OPTIONS.map((d) => [Number(d.value), d.label]),
);
