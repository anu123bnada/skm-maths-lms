import type { Metadata } from "next";
import { cookies } from "next/headers";

import { PageHero } from "@/components/site/section";
import { getI18n } from "@/i18n/server";
import { SESSION_COOKIE } from "@/lib/guardian/cookie";
import { getGuardianReport, linkState } from "@/lib/guardian/service";
import { formatMarks, scorePercent } from "@/lib/student/summary";

import { SendReportCode, VerifyReportCode } from "./report-forms";

// The link is a secret and the page shows private marks: never index it, never send it onward
// in a Referer header, never cache it.
export const metadata: Metadata = {
  title: "Student report",
  robots: { index: false, nocache: true },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

export default async function ReportPage({ params }: { params: Promise<{ token: string }> }) {
  const [{ t, locale }, { token }, store] = await Promise.all([getI18n(), params, cookies()]);
  const c = t.claim;
  const r = c.report;
  const state = await linkState(token);
  const report = state.ok ? await getGuardianReport(store.get(SESSION_COOKIE)?.value, token) : null;
  const copy = {
    errors: c.errors as Record<string, string>,
    sendCode: c.sendCode,
    codeSent: c.codeSent,
    code: c.code,
    verify: c.verify,
  };
  const results = t.studentLms.results;
  const date = new Intl.DateTimeFormat(locale === "si" ? "si-LK" : "en-GB", {
    dateStyle: "medium",
    timeZone: "Asia/Colombo",
  });

  return (
    <>
      <PageHero eyebrow={t.brand.name} title={r.title} lead={report ? "" : r.gateLead} />
      <div className="container-page py-10">
        <div className="mx-auto max-w-2xl space-y-6">
          {!state.ok ? (
            <p
              role="alert"
              className="bg-destructive/10 text-destructive rounded-xl px-4 py-3 text-sm font-medium"
            >
              {c.errors[state.error]}
            </p>
          ) : !report ? (
            <div className="bg-card shadow-card space-y-8 rounded-2xl border p-6 sm:p-8">
              <section>
                <h2 className="text-lg font-bold">{c.step1}</h2>
                <p className="text-muted-foreground mt-1 mb-4 text-sm">{c.step1Lead}</p>
                <SendReportCode token={token} copy={copy} />
              </section>
              <section>
                <h2 className="text-lg font-bold">{c.step2}</h2>
                <div className="mt-3">
                  <VerifyReportCode token={token} copy={copy} />
                </div>
              </section>
            </div>
          ) : (
            <>
              <div className="bg-card shadow-card rounded-2xl border p-6">
                <p className="text-muted-foreground text-sm">{r.student}</p>
                <p className="text-xl font-extrabold break-words">{report.studentName}</p>
                {report.gradeLevel !== null && (
                  <p className="text-muted-foreground mt-1 text-sm">
                    {r.grade} {report.gradeLevel}
                  </p>
                )}
              </div>

              {report.analytics && (
                <div className="bg-card shadow-card rounded-2xl border p-6">
                  <h2 className="text-lg font-bold">{results.summary}</h2>
                  <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      [results.latest, `${report.analytics.latest.percent}%`],
                      [results.average, `${report.analytics.averagePercent}%`],
                      [results.highest, `${report.analytics.highestPercent}%`],
                      [results.lowest, `${report.analytics.lowestPercent}%`],
                    ].map(([label, value]) => (
                      <div key={label} className="bg-muted/40 rounded-xl p-3">
                        <dt className="text-muted-foreground text-xs">{label}</dt>
                        <dd className="tabular mt-1 text-2xl font-extrabold">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  {report.analytics.trend !== null && (
                    <p className="mt-3 text-sm">
                      {results.change}:{" "}
                      <span className="tabular font-bold">
                        {report.analytics.trend > 0 ? "+" : ""}
                        {report.analytics.trend} %
                      </span>
                    </p>
                  )}
                  {report.analytics.history.length >= 2 && (
                    <svg
                      role="img"
                      aria-label={results.history}
                      viewBox="0 0 100 40"
                      preserveAspectRatio="none"
                      className="mt-4 h-24 w-full overflow-visible"
                    >
                      <polyline
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        vectorEffect="non-scaling-stroke"
                        className="text-primary"
                        points={report.analytics.history
                          .map(
                            (h, i) =>
                              `${(i / (report.analytics!.history.length - 1)) * 100},${40 - (h.percent / 100) * 40}`,
                          )
                          .join(" ")}
                      />
                    </svg>
                  )}
                </div>
              )}

              {report.results.length === 0 ? (
                <p className="bg-secondary rounded-xl p-4 text-sm">{r.none}</p>
              ) : (
                <ul className="space-y-3">
                  {report.results.map((row) => {
                    const percent =
                      row.status === "graded" && row.marks !== null
                        ? scorePercent(row.marks, row.maxMarks)
                        : null;
                    return (
                      <li key={row.id} className="bg-card shadow-card rounded-2xl border p-4">
                        <p className="font-bold break-words">{row.title}</p>
                        <p className="text-muted-foreground text-sm break-words">
                          {row.className} · {date.format(new Date(`${row.examDate}T00:00:00`))}
                        </p>
                        <p className="tabular mt-2 text-2xl font-extrabold">
                          {row.status === "graded" && row.marks !== null ? (
                            <>
                              {formatMarks(row.marks)}
                              <span className="text-muted-foreground text-base font-semibold">
                                {" "}
                                / {formatMarks(row.maxMarks)}
                                {percent !== null && ` · ${percent}%`}
                              </span>
                            </>
                          ) : row.status === "absent" ? (
                            r.absent
                          ) : (
                            r.notSubmitted
                          )}
                        </p>
                        {row.passMarks !== null && row.status === "graded" && (
                          <p className="text-muted-foreground text-xs">
                            {r.passMark}: {formatMarks(row.passMarks)}
                          </p>
                        )}
                        {row.rank !== null && (
                          <p className="text-muted-foreground text-xs">
                            {results.rank}: {row.rank}
                          </p>
                        )}
                        {row.feedback && (
                          <p className="bg-secondary mt-2 rounded-xl px-3 py-2 text-sm break-words">
                            <span className="text-muted-foreground font-semibold">
                              {results.feedback}:{" "}
                            </span>
                            {row.feedback}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="text-muted-foreground text-xs">{r.closes}</p>
            </>
          )}
        </div>
      </div>
    </>
  );
}
