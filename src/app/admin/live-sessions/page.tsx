import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, Field, Select, SubmitButton } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Pair, Panel, StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { isUuid } from "@/lib/admin/form";
import { isoToColomboLocal, LIVE_STATUSES } from "@/lib/admin/teaching";
import {
  getLiveSession,
  listClassOptions,
  listLessonOptions,
  listLiveSessions,
} from "@/lib/admin/teaching-data";
import { adminTr } from "@/lib/admin/tr";
import { requirePortal } from "@/lib/auth/session";

import { deleteLiveSession, saveLiveSession } from "./actions";

export const metadata: Metadata = { title: "Live sessions" };

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Colombo",
});

export default async function LiveSessionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const tr = await adminTr();
  await requirePortal("admin");
  const params = await searchParams;
  const edit = typeof params.edit === "string" ? params.edit : "";
  const creating = params.new === "1";

  const [sessions, classes, lessons, current] = await Promise.all([
    listLiveSessions(),
    listClassOptions(),
    listLessonOptions(),
    isUuid(edit) ? getLiveSession(edit) : Promise.resolve(null),
  ]);
  const showForm = creating || Boolean(current);

  return (
    <div>
      <AdminHeader
        title="Live sessions"
        description="Schedule online classes and give students the join link. The link is only shown to students whose month is paid. Times are Sri Lanka time."
        actions={
          <Button asChild>
            <Link href="/admin/live-sessions?new=1#form">{tr("Schedule a session")}</Link>
          </Button>
        }
      />

      {showForm && (
        <Panel
          id="form"
          title={current ? "Edit live session" : "New live session"}
          className="mb-6"
        >
          <ActionForm action={saveLiveSession}>
            {current && <input type="hidden" name="id" value={current.id} />}
            <Pair>
              <Select
                name="class_id"
                label="Class"
                required
                placeholder="Choose a class…"
                defaultValue={current?.classId ?? ""}
                options={classes.map((c) => ({ value: c.id, label: c.title }))}
              />
              <Field
                name="title"
                label="Title"
                required
                maxLength={140}
                defaultValue={current?.title}
              />
            </Pair>
            <Pair>
              <Field
                name="starts_at"
                label="Starts"
                type="datetime-local"
                required
                defaultValue={isoToColomboLocal(current?.startsAt)}
              />
              <Field
                name="ends_at"
                label="Ends"
                type="datetime-local"
                required
                defaultValue={isoToColomboLocal(current?.endsAt)}
              />
            </Pair>
            <Field
              name="join_url"
              label="Join link"
              type="url"
              placeholder="https://"
              defaultValue={current?.joinUrl ?? ""}
              hint="Must start with https://"
            />
            <Pair>
              <Select
                name="status"
                label="Status"
                required
                defaultValue={current?.status ?? "scheduled"}
                options={LIVE_STATUSES.map((s) => ({
                  value: s,
                  label: s[0]!.toUpperCase() + s.slice(1),
                }))}
              />
              <Select
                name="recording_lesson_id"
                label="Recording lesson (after the session)"
                placeholder="None"
                defaultValue={current?.recordingLessonId ?? ""}
                options={lessons.map((l) => ({ value: l.value, label: l.label }))}
                hint="Must be a lesson of the same class."
              />
            </Pair>
            <div className="flex flex-wrap gap-3">
              <SubmitButton>{tr("Save session")}</SubmitButton>
              <Button asChild variant="ghost">
                <Link href="/admin/live-sessions">{tr("Cancel")}</Link>
              </Button>
            </div>
          </ActionForm>
        </Panel>
      )}

      <Panel title={`${sessions.length} sessions`}>
        {sessions.length === 0 ? (
          <EmptyNote>{tr("No live sessions scheduled yet.")}</EmptyNote>
        ) : (
          <ul className="divide-y">
            {sessions.map((s) => (
              <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                <div>
                  <p className="font-semibold">
                    {s.title} <StatusBadge status={s.status} />
                  </p>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {s.className} · {dateFormat.format(new Date(s.startsAt))} to{" "}
                    {dateFormat.format(new Date(s.endsAt))}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/admin/live-sessions?edit=${s.id}#form`}>{tr("Edit")}</Link>
                  </Button>
                  <ActionForm action={deleteLiveSession} compact>
                    <input type="hidden" name="id" value={s.id} />
                    <SubmitButton size="sm" variant="ghost" confirm="Delete this live session?">
                      {tr("Delete")}
                    </SubmitButton>
                  </ActionForm>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
