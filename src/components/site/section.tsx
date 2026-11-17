import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { MathBackdrop } from "@/components/site/math-backdrop";
import { cn } from "@/lib/utils";

/** Compact midnight band that opens every public page (the header sits on top of it). */
export function PageHero({
  eyebrow,
  title,
  lead,
  children,
}: {
  eyebrow?: string;
  title: string;
  lead?: string;
  children?: ReactNode;
}) {
  return (
    <section className="surface-midnight relative isolate overflow-hidden">
      <MathBackdrop density="light" />
      <div className="container-page relative pt-36 pb-16 sm:pt-40 sm:pb-20">
        {eyebrow && <p className="eyebrow text-sky animate-fade-up">{eyebrow}</p>}
        <h1 className="text-title animate-fade-up mt-3 max-w-3xl font-extrabold text-balance delay-1">
          {title}
        </h1>
        {lead && (
          <p className="text-lead animate-fade-up mt-4 max-w-2xl text-white/70 delay-2">{lead}</p>
        )}
        {children && <div className="animate-fade-up mt-8 delay-3">{children}</div>}
      </div>
    </section>
  );
}

export function Section({
  id,
  tone = "default",
  className,
  children,
}: {
  id?: string;
  tone?: "default" | "white" | "midnight";
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className={cn(
        "relative py-20 sm:py-24",
        tone === "white" && "bg-card",
        tone === "midnight" && "surface-midnight isolate overflow-hidden",
        className,
      )}
    >
      {tone === "midnight" && <MathBackdrop density="light" />}
      <div className="container-page relative">{children}</div>
    </section>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  lead,
  tone = "default",
  align = "left",
  action,
}: {
  eyebrow?: string;
  title: string;
  lead?: string;
  tone?: "default" | "midnight";
  align?: "left" | "center";
  action?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "reveal flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between",
        align === "center" && "text-center sm:flex-col sm:items-center",
      )}
    >
      <div className={cn("max-w-2xl", align === "center" && "mx-auto")}>
        {eyebrow && <p className={cn("eyebrow", tone === "midnight" && "text-sky")}>{eyebrow}</p>}
        <h2 className="text-title mt-3 font-extrabold text-balance">{title}</h2>
        {lead && (
          <p
            className={cn(
              "text-lead mt-3",
              tone === "midnight" ? "text-white/70" : "text-muted-foreground",
            )}
          >
            {lead}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** Honest stand-in for content that has not been supplied or published yet. */
export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  tone = "default",
  headingLevel = 3,
  className,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: ReactNode;
  tone?: "default" | "midnight";
  /** Use 2 when the empty state sits directly under the page title. */
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div
      className={cn(
        "reveal rounded-2xl border border-dashed px-6 py-12 text-center",
        tone === "midnight" ? "border-white/20 bg-white/[0.03]" : "bg-card/60",
        className,
      )}
    >
      <span
        className={cn(
          "mx-auto grid size-14 place-items-center rounded-2xl",
          tone === "midnight" ? "text-sky bg-white/10" : "bg-secondary text-primary",
        )}
      >
        <Icon className="size-6" aria-hidden />
      </span>
      <Heading className="mt-5 text-lg font-bold">{title}</Heading>
      <p
        className={cn(
          "mx-auto mt-2 max-w-md text-sm",
          tone === "midnight" ? "text-white/65" : "text-muted-foreground",
        )}
      >
        {body}
      </p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
