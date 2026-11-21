import type { Metadata } from "next";

import { ActionForm, SubmitButton } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { isUuid, isValidDate } from "@/lib/admin/form";
import { ATTENDANCE_STATUSES } from "@/lib/admin/teaching";
import { getAttendanceFor, getRoster, listClassOptions } from "@/lib/admin/teaching-data";
import { adminTr } from "@/lib/admin/tr";
import { requirePortal } from "@/lib/auth/session";

import { saveAttendance } from "./actions";

export const metadata: Metadata = { title: "Attendance" };

const control =
  "bg-background border-input focus-visible:border-primary w-full rounded-xl border px-3.5 py-2.5 text-[0.9375rem]";

function todayInColombo(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const tr = await adminTr();
  await requirePortal("admin");
  const params = await searchParams;
  const pick = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const classes = await listClassOptions();
  const classId =
    isUuid(pick("class")) && classes.some((c) => c.id === pick("class")) ? pick("class") : "";
  const date = isValidDate(pick("date")) ? pick("date") : todayInColombo();

  const [roster, existing] = classId
    ? await Promise.all([getRoster(classId), getAttendanceFor(classId, date)])
    : [[], new Map<string, { status: string; note: string | null }>()];

  return (
    <div>
      <AdminHeader
        title="Attendance"
        description="Pick a class and a date, mark each student, then save once. Saving again for the same class and date edits the sheet."
      />

      <Panel>
        {/* A plain GET form: the chosen class and date live in the URL. */}
        <form method="get" className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
          <div>
            <label htmlFor="class" className="text-sm font-semibold">
              {tr("Class")}
            </label>
            <select id="class" name="class" defaultValue={classId} className={`${control} mt-1.5`}>
              <option value="">{tr("Choose a class…")}</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="date" className="text-sm font-semibold">
              {tr("Date")}
            </label>
            <input
              id="date"
              name="date"
              type="date"
              defaultValue={date}
              className={`${control} mt-1.5`}
            />
          </div>
          <Button type="submit" variant="outline">
            {tr("Load sheet")}
          </Button>
        </form>
      </Panel>

      {classId && (
        <Panel
          className="mt-6"
          title={`${roster.length} active students`}
          description="Only students with an active enrolment are listed. Pending and cancelled enrolments are not."
        >
          {roster.length === 0 ? (
            <EmptyNote>{tr("No active enrolments in this class yet.")}</EmptyNote>
          ) : (
            <ActionForm action={saveAttendance}>
              <input type="hidden" name="class_id" value={classId} />
              <input type="hidden" name="date" value={date} />
              <ul className="divide-y">
                {roster.map((student) => {
                  const current = existing.get(student.id);
                  return (
                    <li
                      key={student.id}
                      className="grid gap-2 py-3 sm:grid-cols-[1fr_9rem_1fr] sm:items-center"
                    >
                      <div>
                        <p className="font-semibold">{student.name}</p>
                        {student.admissionNo && (
                          <p className="text-muted-foreground text-xs">{student.admissionNo}</p>
                        )}
                      </div>
                      <select
                        name={`status_${student.id}`}
                        aria-label={`Status for ${student.name}`}
                        defaultValue={current?.status ?? "present"}
                        className={control}
                      >
                        {ATTENDANCE_STATUSES.map((s) => (
                          <option key={s} value={s} className="capitalize">
                            {s[0]!.toUpperCase() + s.slice(1)}
                          </option>
                        ))}
                      </select>
                      <input
                        name={`note_${student.id}`}
                        aria-label={`Note for ${student.name}`}
                        placeholder="Note (optional)"
                        maxLength={300}
                        defaultValue={current?.note ?? ""}
                        className={control}
                      />
                    </li>
                  );
                })}
              </ul>
              <SubmitButton>
                {existing.size > 0 ? "Update attendance" : "Save attendance"}
              </SubmitButton>
            </ActionForm>
          )}
        </Panel>
      )}
    </div>
  );
}
