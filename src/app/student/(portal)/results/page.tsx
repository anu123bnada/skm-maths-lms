import type { Metadata } from "next";

import { Panel } from "@/components/admin/ui";
import { EmptyState, ProgressBar } from "@/components/student/parts";
import { formatDate } from "@/components/student/ui";
import { getI18n } from "@/i18n/server";
import { pick } from "@/lib/public-content";
import { listMyResults } from "@/lib/student/records";
import { requireStudent } from "@/lib/student/session";
import { analyseResults } from "@/lib/student/result-analytics";
import { formatMarks, scorePercent } from "@/lib/student/summary";

export const metadata: Metadata = { title: "My results" };

export default async function ResultsPage() {
  const [{ student }, { locale, t }] = await Promise.all([requireStudent(), getI18n()]);
  const r = t.studentLms.results;
  const results = await listMyResults(student.id);
  const stats = analyseResults(results);

  return (
    <div>
      <h1 className="text-title font-extrabold">{r.title}</h1>
      <p className="text-muted-foreground mt-2">{r.lead}</p>

      {stats && (
        <Panel className="mt-8" title={r.summary} description={r.summaryLead}>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              [
                r.latest,
                `${stats.latest.percent}%`,
                `${formatMarks(stats.latest.marks)} / ${formatMarks(stats.latest.maxMarks)}`,
              ],
              [r.average, `${stats.averagePercent}%`, `${stats.count} ${r.papers}`],
              [r.highest, `${stats.highestPercent}%`, ""],
              [r.lowest, `${stats.lowestPercent}%`, ""],
            ].map(([label, value, note]) => (
              <div key={label} className="bg-muted/40 rounded-xl p-3">
                <dt className="text-muted-foreground text-xs">{label}</dt>
                <dd className="tabular mt-1 text-2xl font-extrabold">{value}</dd>
                {note && <dd className="text-muted-foreground text-xs">{note}</dd>}
              </div>
            ))}
          </dl>
          {stats.trend !== null && (
            <p className="mt-3 text-sm">
              {r.change}:{" "}
              <span className="tabular font-bold">
                {stats.trend > 0 ? "+" : ""}
                {stats.trend} %
              </span>
            </p>
          )}
          {stats.history.length >= 2 && (
            <div className="mt-4">
              <p className="text-muted-foreground text-xs">{r.history}</p>
              <svg
                role="img"
                aria-label={r.history}
                viewBox="0 0 100 40"
                preserveAspectRatio="none"
                className="mt-1 h-24 w-full overflow-visible"
              >
                <polyline
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                  className="text-primary"
                  points={stats.history
                    .map(
                      (h, i) =>
                        `${(i / (stats.history.length - 1)) * 100},${40 - (h.percent / 100) * 40}`,
                    )
                    .join(" ")}
                />
              </svg>
            </div>
          )}
        </Panel>
      )}

      {results.length === 0 ? (
        <EmptyState className="mt-8">{r.empty}</EmptyState>
      ) : (
        <ul className="mt-8 grid gap-4 md:grid-cols-2">
          {results.map((row) => {
            const percent = scorePercent(row.marks, row.maxMarks);
            return (
              <li key={row.id}>
                <Panel className="h-full">
                  <p className="text-primary text-xs font-semibold">
                    {(r.kind as Record<string, string>)[row.assessmentType] ?? r.kind[row.examKind]}
                  </p>
                  <h2 className="mt-1 font-bold break-words">{row.title}</h2>
                  <p className="text-muted-foreground text-sm break-words">
                    {pick(locale, row.className) || "—"} · {formatDate(row.examDate, locale)}
                  </p>
                  <p className="tabular mt-4 text-3xl font-extrabold">
                    {formatMarks(row.marks)}
                    <span className="text-muted-foreground text-base font-semibold">
                      {" "}
                      / {formatMarks(row.maxMarks)}
                    </span>
                  </p>
                  {percent !== null && (
                    <ProgressBar percent={percent} label={`${percent}%`} className="mt-3" />
                  )}
                  <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                    {row.gradeLetter && (
                      <div className="flex gap-2">
                        <dt className="text-muted-foreground">{r.grade}</dt>
                        <dd className="font-semibold">{row.gradeLetter}</dd>
                      </div>
                    )}
                    {row.classRank !== null && (
                      <div className="flex gap-2">
                        <dt className="text-muted-foreground">{r.rank}</dt>
                        <dd className="tabular font-semibold">{row.classRank}</dd>
                      </div>
                    )}
                  </dl>
                  {row.feedback && (
                    <p className="bg-secondary mt-4 rounded-xl px-3 py-2 text-sm break-words">
                      <span className="text-muted-foreground font-semibold">{r.feedback}: </span>
                      {row.feedback}
                    </p>
                  )}
                </Panel>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
