import Link from "next/link";

import { EmptyNote, Panel } from "@/components/admin/ui";
import type { Locale } from "@/i18n/config";
import type { Section, Student360 } from "@/lib/admin/student-360";

/**
 * Read-only Student 360° panels for the admin student page. Every figure says what it is
 * computed from; a section that failed to load says so instead of showing zero.
 * All wording lives in COPY below, in English and Sinhala (Sinhala needs a native proofread).
 */

type Copy = {
  attendance: string;
  attendanceSince: (day: string) => string;
  noAttendance: string;
  rate: string;
  rateHint: (counted: number, total: number) => string;
  present: string;
  late: string;
  absent: string;
  excused: (n: number) => string;
  streak: (n: number) => string;
  markAttendance: string;
  fees: string;
  feesLead: string;
  noInvoices: string;
  outstanding: string;
  outstandingHint: (n: number) => string;
  paidInvoices: string;
  waived: string;
  invoiceStatus: Record<string, string>;
  reviewSlips: string;
  results: string;
  resultsLead: string;
  noResults: string;
  notPublished: string;
  enterResults: string;
  learning: string;
  learningLead: string;
  lessons: string;
  noLessons: string;
  lessonLine: (completed: number, started: number) => string;
  practice: string;
  noPractice: string;
  finished: string;
  inProgress: (n: number) => string;
  mcq: (percent: number, scored: number, available: number) => string;
  practiceLink: string;
  failed: string;
  currency: string;
};

const COPY: Record<Locale, Copy> = {
  en: {
    attendance: "Attendance",
    attendanceSince: (day) => `Marked sessions since ${day} (last 90 days).`,
    noAttendance: "No attendance marked in this period.",
    rate: "Attendance rate",
    rateHint: (counted, total) => `${counted} of ${total}, excused left out`,
    present: "Present",
    late: "Late",
    absent: "Absent",
    excused: (n) => `${n} excused`,
    streak: (n) => `Absent at the last ${n} marked sessions in a row.`,
    markAttendance: "Mark or correct attendance",
    fees: "Fees",
    feesLead: "From this student's invoices and verified payments.",
    noInvoices: "No invoices issued yet.",
    outstanding: "Outstanding",
    outstandingHint: (n) => `${n} open invoice(s), less verified payments`,
    paidInvoices: "Paid invoices",
    waived: "Waived",
    invoiceStatus: {
      unpaid: "Unpaid",
      pending_review: "Slip in review",
      paid: "Paid",
      waived: "Waived",
      void: "Void",
    },
    reviewSlips: "Review slips and invoices in Payments",
    results: "Results",
    resultsLead: "Latest 10 exam results, published or not.",
    noResults: "No results entered.",
    notPublished: "not published",
    enterResults: "Enter or publish results",
    learning: "Learning activity",
    learningLead: "Lesson progress and Practice Hub quizzes.",
    lessons: "Lessons",
    noLessons: "No lesson opened yet.",
    lessonLine: (completed, started) => `${completed} completed of ${started} started`,
    practice: "Practice",
    noPractice: "No practice quizzes yet.",
    finished: "finished",
    inProgress: (n) => `${n} in progress`,
    mcq: (percent, scored, available) =>
      `multiple-choice score ${percent}% (${scored} of ${available} marks)`,
    practiceLink: "Practice bank and marking",
    failed: "Could not load this section. Reload the page; if it persists, check the server log.",
    currency: "Rs.",
  },
  si: {
    attendance: "පැමිණීම",
    attendanceSince: (day) => `${day} සිට සලකුණු කළ සැසි (පසුගිය දින 90).`,
    noAttendance: "මෙම කාලය තුළ පැමිණීම සලකුණු කර නැත.",
    rate: "පැමිණීමේ අනුපාතය",
    rateHint: (counted, total) => `${total} න් ${counted}, අවසර ඇත්තන් හැර`,
    present: "පැමිණි",
    late: "ප්‍රමාද",
    absent: "නොපැමිණි",
    excused: (n) => `අවසර ඇති ${n}`,
    streak: (n) => `සලකුණු කළ අවසාන සැසි ${n} ම අඛණ්ඩව නොපැමිණ ඇත.`,
    markAttendance: "පැමිණීම සලකුණු කරන්න හෝ නිවැරදි කරන්න",
    fees: "ගාස්තු",
    feesLead: "මෙම සිසුවාගේ ඉන්වොයිස් සහ සත්‍යාපිත ගෙවීම් වලින්.",
    noInvoices: "ඉන්වොයිස් තවම නිකුත් කර නැත.",
    outstanding: "ගෙවීමට ඇති",
    outstandingHint: (n) => `විවෘත ඉන්වොයිස් ${n}, සත්‍යාපිත ගෙවීම් අඩු කළ පසු`,
    paidInvoices: "ගෙවූ ඉන්වොයිස්",
    waived: "නිදහස් කළ",
    invoiceStatus: {
      unpaid: "ගෙවා නැත",
      pending_review: "රිසිට්පත සමාලෝචනයේ",
      paid: "ගෙවා ඇත",
      waived: "නිදහස් කළ",
      void: "අවලංගු",
    },
    reviewSlips: "ගෙවීම් පිටුවේ රිසිට්පත් සහ ඉන්වොයිස් සමාලෝචනය කරන්න",
    results: "ප්‍රතිඵල",
    resultsLead: "නවතම විභාග ප්‍රතිඵල 10, ප්‍රකාශිත හෝ නැතිව.",
    noResults: "ප්‍රතිඵල ඇතුළත් කර නැත.",
    notPublished: "ප්‍රකාශ කර නැත",
    enterResults: "ප්‍රතිඵල ඇතුළත් කරන්න හෝ ප්‍රකාශ කරන්න",
    learning: "ඉගෙනුම් ක්‍රියාකාරකම්",
    learningLead: "පාඩම් ප්‍රගතිය සහ පුහුණු මධ්‍යස්ථාන ප්‍රශ්නාවලි.",
    lessons: "පාඩම්",
    noLessons: "පාඩමක් තවම විවෘත කර නැත.",
    lessonLine: (completed, started) => `ආරම්භ කළ ${started} න් ${completed} ක් සම්පූර්ණයි`,
    practice: "පුහුණුව",
    noPractice: "පුහුණු ප්‍රශ්නාවලි තවම නැත.",
    finished: "අවසන් කළ",
    inProgress: (n) => `${n} ක් සිදුවෙමින් පවතී`,
    mcq: (percent, scored, available) => `බහුවරණ ලකුණු ${percent}% (${available} න් ${scored})`,
    practiceLink: "ප්‍රශ්න බැංකුව සහ ලකුණු කිරීම",
    failed: "මෙම කොටස පූරණය කළ නොහැකි විය. පිටුව නැවත පූරණය කරන්න; ඒ නොවේ නම් සේවාදායක සටහන පරීක්ෂා කරන්න.",
    currency: "රු.",
  },
};

function SourceLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-primary mt-3 inline-block text-sm font-semibold">
      {children}
    </Link>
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

export function Student360Panels({ data, locale }: { data: Student360; locale: Locale }) {
  const c = COPY[locale];
  const tag = locale === "si" ? "si-LK" : "en-GB";
  const money = new Intl.NumberFormat(tag, { maximumFractionDigits: 2 });
  const monthFmt = new Intl.DateTimeFormat(tag, { month: "short", year: "numeric" });
  const dayFmt = new Intl.DateTimeFormat(tag, { dateStyle: "medium" });
  const month = (iso: string) => (iso ? monthFmt.format(new Date(`${iso}T00:00:00`)) : "—");
  const day = (iso: string) => (iso ? dayFmt.format(new Date(`${iso}T00:00:00`)) : "—");

  function render<T>(section: Section<T>, body: (data: T) => React.ReactNode) {
    return section.ok ? (
      body(section.data)
    ) : (
      <p role="alert" className="text-destructive text-sm">
        {c.failed}
      </p>
    );
  }

  return (
    <>
      <Panel title={c.attendance} description={c.attendanceSince(day(data.attendanceSince))}>
        {render(data.attendance, (a) =>
          a.marked === 0 ? (
            <EmptyNote>{c.noAttendance}</EmptyNote>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat
                  label={c.rate}
                  value={a.ratePercent === null ? "—" : `${a.ratePercent}%`}
                  hint={c.rateHint(a.present + a.late, a.present + a.late + a.absent)}
                />
                <Stat label={c.present} value={String(a.present)} />
                <Stat label={c.late} value={String(a.late)} />
                <Stat label={c.absent} value={String(a.absent)} hint={c.excused(a.excused)} />
              </div>
              {a.currentAbsentStreak >= 2 && (
                <p className="text-destructive mt-3 text-sm font-medium">
                  {c.streak(a.currentAbsentStreak)}
                </p>
              )}
            </>
          ),
        )}
        <SourceLink href="/admin/attendance">{c.markAttendance}</SourceLink>
      </Panel>

      <Panel title={c.fees} description={c.feesLead}>
        {render(data.billing, ({ summary, recent }) =>
          summary.invoices === 0 ? (
            <EmptyNote>{c.noInvoices}</EmptyNote>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Stat
                  label={c.outstanding}
                  value={`${c.currency} ${money.format(summary.outstandingLkr)}`}
                  hint={c.outstandingHint(summary.openInvoices)}
                />
                <Stat label={c.paidInvoices} value={String(summary.paid)} />
                <Stat label={c.waived} value={String(summary.waived)} />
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
                      {c.currency} {money.format(i.amountLkr)} ·{" "}
                      {c.invoiceStatus[i.status] ?? i.status}
                    </span>
                  </li>
                ))}
              </ul>
              <Link
                href="/admin/payments"
                className="text-primary mt-3 inline-block text-sm font-semibold"
              >
                {c.reviewSlips}
              </Link>
            </>
          ),
        )}
      </Panel>

      <Panel title={c.results} description={c.resultsLead}>
        {render(data.results, (rows) =>
          rows.length === 0 ? (
            <EmptyNote>{c.noResults}</EmptyNote>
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
                      <span className="text-muted-foreground"> · {c.notPublished}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ),
        )}
        <SourceLink href="/admin/results">{c.enterResults}</SourceLink>
      </Panel>

      <Panel title={c.learning} description={c.learningLead}>
        <h3 className="text-sm font-bold">{c.lessons}</h3>
        {render(data.progress, (rows) =>
          rows.length === 0 ? (
            <p className="text-muted-foreground mt-1 text-sm">{c.noLessons}</p>
          ) : (
            <ul className="mt-1 text-sm">
              {rows.map((p) => (
                <li key={p.className}>
                  {p.className}: {c.lessonLine(p.completed, p.started)}
                </li>
              ))}
            </ul>
          ),
        )}
        <h3 className="mt-4 text-sm font-bold">{c.practice}</h3>
        {render(data.practice, (p) =>
          p.finished === 0 && p.inProgress === 0 ? (
            <p className="text-muted-foreground mt-1 text-sm">{c.noPractice}</p>
          ) : (
            <p className="mt-1 text-sm">
              <span className="tabular">{p.finished}</span> {c.finished}
              {p.inProgress > 0 && `, ${c.inProgress(p.inProgress)}`}
              {p.mcqPercent !== null && ` · ${c.mcq(p.mcqPercent, p.mcqScored, p.mcqAvailable)}`}
            </p>
          ),
        )}
        <SourceLink href="/admin/practice">{c.practiceLink}</SourceLink>
      </Panel>
    </>
  );
}
