import Link from "next/link";

import { EmptyNote, Panel } from "@/components/admin/ui";
import type { Section, Student360 } from "@/lib/admin/student-360";

/**
 * Read-only Student 360° panels for the admin student page. Every figure says what it is
 * computed from; a section that failed to load says so instead of showing zero.
 */

const lkr = new Intl.NumberFormat("en-LK", { maximumFractionDigits: 2 });
const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" });
const dayFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });
const month = (iso: string) => (iso ? monthFmt.format(new Date(`${iso}T00:00:00`)) : "—");
const day = (iso: string) => (iso ? dayFmt.format(new Date(`${iso}T00:00:00`)) : "—");

const INVOICE_LABEL: Record<string, string> = {
  unpaid: "Unpaid",
  pending_review: "Slip in review",
  paid: "Paid",
  waived: "Waived",
  void: "Void",
};

function SourceLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-primary mt-3 inline-block text-sm font-semibold">
      {children}
    </Link>
  );
}

function Failed() {
  return (
    <p role="alert" className="text-destructive text-sm">
      Could not load this section. Reload the page; if it persists, check the server log.
    </p>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="bg-muted/40 rounded-xl p-3">
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="tabular mt-1 text-lg font-bold">{value}</p>
      {hint && <p className="text-muted-foreground mt-0.5 text-xs">{hint}</p>}
    </div>
  );
}

function render<T>(section: Section<T>, body: (data: T) => React.ReactNode) {
  return section.ok ? body(section.data) : <Failed />;
}

export function Student360Panels({ data }: { data: Student360 }) {
  return (
    <>
      <Panel
        title="Attendance"
        description={`Marked sessions since ${day(data.attendanceSince)} (last 90 days).`}
      >
        {render(data.attendance, (a) =>
          a.marked === 0 ? (
            <EmptyNote>No attendance marked in this period.</EmptyNote>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat
                  label="Attendance rate"
                  value={a.ratePercent === null ? "—" : `${a.ratePercent}%`}
                  hint={`${a.present + a.late} of ${a.present + a.late + a.absent}, excused left out`}
                />
                <Stat label="Present" value={String(a.present)} />
                <Stat label="Late" value={String(a.late)} />
                <Stat label="Absent" value={String(a.absent)} hint={`${a.excused} excused`} />
              </div>
              {a.currentAbsentStreak >= 2 && (
                <p className="text-destructive mt-3 text-sm font-medium">
                  Absent at the last {a.currentAbsentStreak} marked sessions in a row.
                </p>
              )}
            </>
          ),
        )}
        <SourceLink href="/admin/attendance">Mark or correct attendance</SourceLink>
      </Panel>

      <Panel title="Fees" description="From this student's invoices and verified payments.">
        {render(data.billing, ({ summary, recent }) =>
          summary.invoices === 0 ? (
            <EmptyNote>No invoices issued yet.</EmptyNote>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Stat
                  label="Outstanding"
                  value={`Rs. ${lkr.format(summary.outstandingLkr)}`}
                  hint={`${summary.openInvoices} open invoice(s), less verified payments`}
                />
                <Stat label="Paid invoices" value={String(summary.paid)} />
                <Stat label="Waived" value={String(summary.waived)} />
              </div>
              <ul className="mt-4 divide-y text-sm">
                {recent.map((i) => (
                  <li key={i.invoiceNo} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>
                      <span className="tabular font-semibold">
                        SKM-{String(i.invoiceNo).padStart(6, "0")}
                      </span>{" "}
                      <span className="text-muted-foreground">
                        · {month(i.billingMonth)} · {i.className}
                      </span>
                    </span>
                    <span className="tabular">
                      Rs. {lkr.format(i.amountLkr)} · {INVOICE_LABEL[i.status] ?? i.status}
                    </span>
                  </li>
                ))}
              </ul>
              <Link
                href="/admin/payments"
                className="text-primary mt-3 inline-block text-sm font-semibold"
              >
                Review slips and invoices in Payments
              </Link>
            </>
          ),
        )}
      </Panel>

      <Panel title="Results" description="Latest 10 exam results, published or not.">
        {render(data.results, (rows) =>
          rows.length === 0 ? (
            <EmptyNote>No results entered.</EmptyNote>
          ) : (
            <ul className="divide-y text-sm">
              {rows.map((r, index) => (
                <li key={index} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>
                    <span className="font-semibold">{r.title}</span>{" "}
                    <span className="text-muted-foreground">
                      · {day(r.examDate)} · {r.className}
                    </span>
                  </span>
                  <span className="tabular">
                    {r.marks} / {r.maxMarks}
                    {r.maxMarks > 0 && ` (${Math.round((r.marks / r.maxMarks) * 100)}%)`}
                    {!r.published && (
                      <span className="text-muted-foreground"> · not published</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ),
        )}
        <SourceLink href="/admin/results">Enter or publish results</SourceLink>
      </Panel>

      <Panel title="Learning activity" description="Lesson progress and Practice Hub quizzes.">
        <h3 className="text-sm font-bold">Lessons</h3>
        {render(data.progress, (rows) =>
          rows.length === 0 ? (
            <p className="text-muted-foreground mt-1 text-sm">No lesson opened yet.</p>
          ) : (
            <ul className="mt-1 text-sm">
              {rows.map((p) => (
                <li key={p.className}>
                  {p.className}: <span className="tabular">{p.completed}</span> completed of{" "}
                  <span className="tabular">{p.started}</span> started
                </li>
              ))}
            </ul>
          ),
        )}
        <h3 className="mt-4 text-sm font-bold">Practice</h3>
        {render(data.practice, (p) =>
          p.finished === 0 && p.inProgress === 0 ? (
            <p className="text-muted-foreground mt-1 text-sm">No practice quizzes yet.</p>
          ) : (
            <p className="mt-1 text-sm">
              <span className="tabular">{p.finished}</span> finished
              {p.inProgress > 0 && `, ${p.inProgress} in progress`}
              {p.mcqPercent !== null &&
                ` · multiple-choice score ${p.mcqPercent}% (${p.mcqScored} of ${p.mcqAvailable} marks)`}
            </p>
          ),
        )}
        <SourceLink href="/admin/practice">Practice bank and marking</SourceLink>
      </Panel>
    </>
  );
}
