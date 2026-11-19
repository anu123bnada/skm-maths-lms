import type { Metadata } from "next";

import { Panel } from "@/components/admin/ui";
import { EmptyState, ProgressBar } from "@/components/student/parts";
import { formatDate } from "@/components/student/ui";
import { getI18n } from "@/i18n/server";
import { pick } from "@/lib/public-content";
import { listMyResults } from "@/lib/student/records";
import { requireStudent } from "@/lib/student/session";
import { formatMarks, scorePercent } from "@/lib/student/summary";

export const metadata: Metadata = { title: "My results" };

export default async function ResultsPage() {
  const [{ student }, { locale, t }] = await Promise.all([requireStudent(), getI18n()]);
  const r = t.studentLms.results;
  const results = await listMyResults(student.id);

  return (
    <div>
      <h1 className="text-title font-extrabold">{r.title}</h1>
      <p className="text-muted-foreground mt-2">{r.lead}</p>

      {results.length === 0 ? (
        <EmptyState className="mt-8">{r.empty}</EmptyState>
      ) : (
        <ul className="mt-8 grid gap-4 md:grid-cols-2">
          {results.map((row) => {
            const percent = scorePercent(row.marks, row.maxMarks);
            return (
              <li key={row.id}>
                <Panel className="h-full">
                  <p className="text-primary text-xs font-semibold">{r.kind[row.examKind]}</p>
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
                </Panel>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
