import { ExternalLink, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Panel } from "@/components/admin/ui";
import { EmptyState, formatDateTime } from "@/components/student/parts";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { pick } from "@/lib/public-content";
import { listLiveSessions, type LiveSession } from "@/lib/student/live";
import { requireStudent } from "@/lib/student/session";
import { sessionPhase, type SessionPhase } from "@/lib/student/summary";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Live classes" };

const PHASE_STYLE: Record<SessionPhase, string> = {
  live: "bg-destructive/10 text-destructive",
  upcoming: "bg-secondary text-secondary-foreground",
  ended: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground",
};

export default async function LiveClassesPage() {
  const [, { locale, t }] = await Promise.all([requireStudent(), getI18n()]);
  const l = t.studentLms.live;
  const sessions = await listLiveSessions();
  const now = new Date();

  const withPhase = sessions.map((session) => ({ session, phase: sessionPhase(session, now) }));
  const upcoming = withPhase.filter((x) => x.phase === "live" || x.phase === "upcoming");
  const recent = withPhase.filter((x) => x.phase === "ended" || x.phase === "cancelled").reverse();

  const renderSession = ({ session, phase }: { session: LiveSession; phase: SessionPhase }) => (
    <li key={session.id} className="rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold break-words">{session.title}</p>
          <p className="text-muted-foreground text-sm break-words">
            {pick(locale, session.className) || "—"}
          </p>
        </div>
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
            PHASE_STYLE[phase],
          )}
        >
          {l.phase[phase]}
        </span>
      </div>
      <p className="tabular mt-2 text-sm">{formatDateTime(session.startsAt, locale)}</p>

      {(phase === "live" || phase === "upcoming") &&
        (session.joinUrl ? (
          <Button asChild size="sm" className="mt-3">
            <a href={session.joinUrl} target="_blank" rel="noopener noreferrer">
              {l.join}
              <ExternalLink aria-hidden />
            </a>
          </Button>
        ) : (
          <p className="text-muted-foreground mt-3 text-sm">{l.noLink}</p>
        ))}

      {session.recordingLessonId && phase === "ended" && (
        <Link
          href={`/student/lessons/${session.recordingLessonId}`}
          className="text-primary mt-3 inline-block text-sm font-semibold hover:underline"
        >
          {l.recording}
        </Link>
      )}
    </li>
  );

  return (
    <div>
      <h1 className="text-title font-extrabold">{l.title}</h1>
      <p className="text-muted-foreground mt-2">{l.lead}</p>

      {sessions.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            action={
              <Button asChild variant="outline">
                <Link href="/student/payments">{l.checkPayments}</Link>
              </Button>
            }
          >
            <Video className="mx-auto mb-2 size-8" aria-hidden />
            {l.empty}
            <span className="mt-2 block">{l.emptyHint}</span>
          </EmptyState>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <Panel title={l.upcoming}>
            {upcoming.length === 0 ? (
              <EmptyState>{l.noUpcoming}</EmptyState>
            ) : (
              <ul className="space-y-3">{upcoming.map(renderSession)}</ul>
            )}
          </Panel>
          <Panel title={l.recent}>
            {recent.length === 0 ? (
              <EmptyState>{l.noRecent}</EmptyState>
            ) : (
              <ul className="space-y-3">{recent.map(renderSession)}</ul>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
