import type { ReactNode } from "react";

import type { Dictionary } from "@/i18n/dictionaries";
import type { RevisionStage } from "@/lib/practice/scoring";
import { cn } from "@/lib/utils";

const STAGE_STYLE: Record<RevisionStage, string> = {
  not_started: "bg-muted text-muted-foreground",
  needs_work: "bg-destructive/10 text-destructive",
  improving: "bg-warning/15 text-warning",
  strong: "bg-success/12 text-success",
};

const BAR_STYLE: Record<RevisionStage, string> = {
  not_started: "bg-muted-foreground/40",
  needs_work: "bg-destructive",
  improving: "bg-warning",
  strong: "bg-success",
};

export function StageBadge({ stage, t }: { stage: RevisionStage; t: Dictionary }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        STAGE_STYLE[stage],
      )}
    >
      {t.practice.revision.stage[stage]}
    </span>
  );
}

/** A labelled bar. The number is always printed too, so colour is never the only signal. */
export function Meter({
  label,
  value,
  stage,
}: {
  label: string;
  /** 0 to 100, or null when there is nothing to measure yet. */
  value: number | null;
  stage: RevisionStage;
}) {
  const width = value === null ? 0 : Math.min(100, Math.max(0, value));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold tabular-nums">{value === null ? "—" : `${value}%`}</span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value ?? 0}
        className="bg-muted mt-1 h-2 overflow-hidden rounded-full"
      >
        <div
          className={cn("h-full rounded-full", BAR_STYLE[stage])}
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="bg-card rounded-2xl border p-4">
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="mt-1 text-2xl font-extrabold tabular-nums">{value}</p>
      {hint && <p className="text-muted-foreground mt-1 text-xs">{hint}</p>}
    </div>
  );
}

/** Question or option text in the reader's language. Preserves line breaks, never renders HTML. */
export function QuestionText({
  text,
  fallback,
  className,
}: {
  text: string | null;
  fallback: string;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "break-words whitespace-pre-wrap",
        !text && "text-muted-foreground italic",
        className,
      )}
    >
      {text ?? fallback}
    </p>
  );
}
