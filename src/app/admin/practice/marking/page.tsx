import { adminTr } from "@/lib/admin/tr";
import type { Metadata } from "next";

import { ActionForm, Field, SubmitButton } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Panel, StatusBadge } from "@/components/admin/ui";
import { PracticeAdminNav } from "@/components/practice/admin-nav";
import { listPendingMarking, listRecentAttempts } from "@/lib/practice/admin";
import { summariseAttempt } from "@/lib/practice/scoring";
import { requirePortal } from "@/lib/auth/session";

import { markWrittenAnswer } from "../actions";

export const metadata: Metadata = { title: "Practice marking" };

const when = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Colombo",
      }).format(new Date(iso))
    : "—";

export default async function MarkingPage() {
  await requirePortal("admin");
  const tr = await adminTr();
  const [pending, recent] = await Promise.all([listPendingMarking(), listRecentAttempts()]);

  return (
    <div>
      <AdminHeader
        title="Marking and results"
        description="Written answers are never marked automatically. Each one waits here for a teacher, and the student's total stays hidden until every written answer is marked."
      />
      <PracticeAdminNav current="marking" />

      <Panel title={`Written answers to mark (${pending.length})`}>
        {pending.length === 0 ? (
          <EmptyNote>Nothing is waiting for marking.</EmptyNote>
        ) : (
          <ul className="space-y-5">
            {pending.map((a) => (
              <li key={a.answerId} className="rounded-xl border p-4">
                <p className="text-muted-foreground text-xs">
                  {a.studentName} · {a.scope} · submitted {when(a.submittedAt)}
                </p>
                <p className="mt-2 font-medium break-words whitespace-pre-wrap">{a.questionBody}</p>
                <div className="bg-muted/50 mt-3 rounded-xl p-3 text-sm">
                  <p className="font-semibold">Student&apos;s answer</p>
                  <p className="break-words whitespace-pre-wrap">{a.answerText}</p>
                </div>
                {a.modelAnswer && (
                  <div className="mt-3 rounded-xl border p-3 text-sm">
                    <p className="font-semibold">Model answer</p>
                    <p className="break-words whitespace-pre-wrap">{a.modelAnswer}</p>
                  </div>
                )}
                <ActionForm
                  action={markWrittenAnswer}
                  className="mt-4 flex flex-wrap items-end gap-3 space-y-0"
                >
                  <input type="hidden" name="answer_id" value={a.answerId} />
                  <input type="hidden" name="max" value={a.maxMarks} />
                  <Field
                    name="marks"
                    label={`Marks (out of ${a.maxMarks})`}
                    inputMode="decimal"
                    required
                    className="w-40"
                  />
                  <SubmitButton size="sm">Save marks</SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Recent finished attempts" className="mt-6">
        {recent.length === 0 ? (
          <EmptyNote>No student has finished a practice quiz yet.</EmptyNote>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-muted-foreground text-xs">
                <tr>
                  <th className="py-2 pr-3 font-semibold">{tr("Student")}</th>
                  <th className="py-2 pr-3 font-semibold">{tr("Topic or paper")}</th>
                  <th className="py-2 pr-3 font-semibold">{tr("Submitted")}</th>
                  <th className="py-2 pr-3 font-semibold">{tr("Multiple choice")}</th>
                  <th className="py-2 pr-3 font-semibold">{tr("Written")}</th>
                  <th className="py-2 pr-3 font-semibold">{tr("Status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {recent.map((a) => {
                  const summary = summariseAttempt(a);
                  return (
                    <tr key={a.id}>
                      <td className="py-2 pr-3 font-medium">{a.studentName}</td>
                      <td className="py-2 pr-3">{a.scope}</td>
                      <td className="py-2 pr-3">
                        {when(a.submittedAt)}
                        {a.timedOut && (
                          <span className="text-warning ml-1 text-xs">(timed out)</span>
                        )}
                      </td>
                      <td className="py-2 pr-3 tabular-nums">
                        {a.autoMax > 0 ? `${a.autoScore}/${a.autoMax} (${summary.autoPct}%)` : "—"}
                      </td>
                      <td className="py-2 pr-3 tabular-nums">
                        {a.manualMax === 0
                          ? "—"
                          : summary.awaitingMarking > 0
                            ? `${summary.awaitingMarking} to mark`
                            : `${a.manualScore}/${a.manualMax}`}
                      </td>
                      <td className="py-2 pr-3">
                        <StatusBadge
                          status={a.status === "graded" ? "published" : "draft"}
                          label={a.status === "graded" ? "Marked" : "Awaiting marking"}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
