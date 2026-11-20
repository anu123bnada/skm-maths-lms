import Link from "next/link";

import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { ActionForm, Field, SubmitButton } from "@/components/admin/form";
import { StatusBadge } from "@/components/admin/ui";
import { reviewEnrollment, setEnrollmentExpiry } from "@/app/admin/enrollments/actions";
import type { AdminEnrollment } from "@/lib/admin/data";
import { actionsFor } from "@/lib/admin/enrollment";

const STATUS_BADGE: Record<AdminEnrollment["status"], string> = {
  pending: "new",
  active: "active",
  paused: "draft",
  cancelled: "inactive",
  completed: "archived",
};

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Colombo" });
const fmt = (value: string) =>
  dateFmt.format(new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00+05:30` : value));

/** One enrolment with its review actions, expiry and history. Used on the review queue and student pages. */
export function EnrollmentCard({
  enrollment: e,
  show,
}: {
  enrollment: AdminEnrollment;
  /** Which side to link: the student (review queue) or the class (student page). */
  show: "student" | "class";
}) {
  const actions = actionsFor(e.status);
  const decisive = actions.filter(
    (a) => a.action === "approve" || a.action === "resume" || a.action === "reactivate",
  );
  const others = actions.filter((a) => !decisive.includes(a));

  return (
    <article className="rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {show === "student" ? (
            <Link
              href={`/admin/students/${e.studentId}`}
              className="text-primary font-semibold hover:underline"
            >
              {e.studentName || "Student"}
            </Link>
          ) : null}
          <p className={show === "student" ? "text-muted-foreground text-sm" : "font-semibold"}>
            <Link href={`/admin/classes/${e.classId}`} className="hover:underline">
              {e.classGrade ? `G${e.classGrade} · ` : ""}
              {e.classTitle || "Class"}
            </Link>
          </p>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {e.status === "pending" ? "Requested" : "Since"} {fmt(e.enrolledOn)}
            {e.accessExpiresOn && ` · access until ${fmt(e.accessExpiresOn)}`}
            {e.endedOn && ` · ended ${fmt(e.endedOn)}`}
          </p>
        </div>
        <StatusBadge status={STATUS_BADGE[e.status]} label={e.status} />
      </div>

      {e.requestNote && (
        <p className="bg-muted mt-3 rounded-lg px-3 py-2 text-sm">
          <span className="font-semibold">Student: </span>
          {e.requestNote}
        </p>
      )}

      {actions.length > 0 && (
        <ActionForm action={reviewEnrollment} className="mt-4 space-y-3">
          <input type="hidden" name="id" value={e.id} />
          <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
            <Field
              name="review_note"
              label="Note to student"
              maxLength={500}
              hint="Required when rejecting."
            />
            {decisive.length > 0 && (
              <Field
                name="access_expires_on"
                label="Access until"
                type="date"
                hint="Optional end date."
                defaultValue={e.accessExpiresOn ?? ""}
              />
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {decisive.map((a) => (
              <button
                key={a.action}
                type="submit"
                name="action"
                value={a.action}
                className="bg-primary text-primary-foreground hover:bg-royal-deep h-9 rounded-full px-4 text-[0.8125rem] font-semibold"
              >
                {a.label}
              </button>
            ))}
            {/* Reject, pause, complete and cancel change a student's access: ask first. */}
            {others.map((a) => (
              <ConfirmSubmit
                key={a.action}
                name="action"
                value={a.action}
                confirm={`${a.label} for ${e.studentName || "this student"} (${e.classTitle || "this class"})?`}
                className="hover:bg-muted h-9 rounded-full border px-4 text-[0.8125rem] font-semibold"
              >
                {a.label}
              </ConfirmSubmit>
            ))}
          </div>
        </ActionForm>
      )}

      {(e.status === "active" || e.status === "paused") && (
        <details className="mt-3">
          <summary className="text-primary cursor-pointer text-sm font-semibold">
            Change access end date
          </summary>
          <ActionForm
            action={setEnrollmentExpiry}
            className="mt-3 flex flex-wrap items-end gap-3 space-y-0"
          >
            <input type="hidden" name="id" value={e.id} />
            <Field
              name="access_expires_on"
              label="Access until"
              type="date"
              defaultValue={e.accessExpiresOn ?? ""}
              hint="Leave empty for no end date."
            />
            <SubmitButton size="sm" variant="outline">
              Save date
            </SubmitButton>
          </ActionForm>
        </details>
      )}

      {e.events.length > 0 && (
        <details className="mt-3">
          <summary className="text-muted-foreground cursor-pointer text-sm font-semibold">
            History ({e.events.length})
          </summary>
          <ol className="mt-2 space-y-1 border-l-2 pl-4 text-sm">
            {e.events.map((ev, index) => (
              <li key={index}>
                <span className="text-muted-foreground">{fmt(ev.at)} · </span>
                {ev.fromStatus ? `${ev.fromStatus} → ${ev.toStatus}` : ev.toStatus}
                {ev.expires && ` (until ${fmt(ev.expires)})`}
                {ev.note && <span className="text-muted-foreground"> · “{ev.note}”</span>}
              </li>
            ))}
          </ol>
        </details>
      )}
    </article>
  );
}
