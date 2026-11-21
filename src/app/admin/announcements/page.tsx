import { Pin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import {
  ActionForm,
  Checkbox,
  Field,
  Select,
  SubmitButton,
  TextArea,
} from "@/components/admin/form";
import { AdminHeader, EmptyNote, Pair, Panel, StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { isUuid } from "@/lib/admin/form";
import { AUDIENCES, isoToColomboLocal, PUBLISH_STATUSES } from "@/lib/admin/teaching";
import {
  getAnnouncement,
  listAnnouncements,
  listClassOptions,
  listGradeOptions,
} from "@/lib/admin/teaching-data";
import { adminTr } from "@/lib/admin/tr";
import { requirePortal } from "@/lib/auth/session";

import { deleteAnnouncement, saveAnnouncement, setAnnouncementPinned } from "./actions";

export const metadata: Metadata = { title: "Announcements" };

const AUDIENCE_LABEL: Record<string, string> = {
  public: "Everyone, including the public website",
  students: "All signed-in students",
  class: "One class",
  grade: "One grade",
};

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Colombo",
});

export default async function AnnouncementsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const tr = await adminTr();
  await requirePortal("admin");
  const params = await searchParams;
  const edit = typeof params.edit === "string" ? params.edit : "";
  const creating = params.new === "1";

  const [items, classes, grades, current] = await Promise.all([
    listAnnouncements(),
    listClassOptions(),
    listGradeOptions(),
    isUuid(edit) ? getAnnouncement(edit) : Promise.resolve(null),
  ]);
  const showForm = creating || Boolean(current);
  const className = new Map(classes.map((c) => [c.id, c.title]));
  const gradeName = new Map(grades.map((g) => [g.value, g.label]));

  return (
    <div>
      <AdminHeader
        title="Announcements"
        description="Notices for students and the public site. A published notice appears at its publish time and disappears at its expiry time. Times are Sri Lanka time."
        actions={
          <Button asChild>
            <Link href="/admin/announcements?new=1#form">{tr("New announcement")}</Link>
          </Button>
        }
      />

      {showForm && (
        <Panel
          id="form"
          title={current ? "Edit announcement" : "New announcement"}
          className="mb-6"
        >
          <ActionForm action={saveAnnouncement}>
            {current && <input type="hidden" name="id" value={current.id} />}
            <Pair>
              <Field
                name="title_en"
                label="Title (English)"
                required
                defaultValue={current?.titleEn}
                maxLength={140}
              />
              <Field
                name="title_si"
                label="Title (Sinhala)"
                required
                lang="si"
                defaultValue={current?.titleSi}
                maxLength={140}
              />
            </Pair>
            <Pair>
              <TextArea
                name="body_en"
                label="Message (English)"
                defaultValue={current?.bodyEn ?? ""}
                maxLength={4000}
              />
              <TextArea
                name="body_si"
                label="Message (Sinhala)"
                lang="si"
                defaultValue={current?.bodySi ?? ""}
                maxLength={4000}
              />
            </Pair>
            <div className="grid gap-5 sm:grid-cols-3">
              <Select
                name="audience"
                label="Who sees it"
                required
                defaultValue={current?.audience ?? "students"}
                options={AUDIENCES.map((a) => ({ value: a, label: AUDIENCE_LABEL[a]! }))}
              />
              <Select
                name="class_id"
                label="Class (if one class)"
                placeholder="—"
                defaultValue={current?.classId ?? ""}
                options={classes.map((c) => ({ value: c.id, label: c.title }))}
              />
              <Select
                name="grade_id"
                label="Grade (if one grade)"
                placeholder="—"
                defaultValue={current?.gradeId ?? ""}
                options={grades}
              />
            </div>
            <div className="grid gap-5 sm:grid-cols-3">
              <Select
                name="status"
                label="Status"
                required
                defaultValue={current?.status ?? "draft"}
                options={PUBLISH_STATUSES.map((s) => ({
                  value: s,
                  label: s[0]!.toUpperCase() + s.slice(1),
                }))}
                hint="Only published notices are visible."
              />
              <Field
                name="publish_at"
                label="Publish at"
                type="datetime-local"
                defaultValue={isoToColomboLocal(current?.publishAt)}
                hint="Blank = as soon as published."
              />
              <Field
                name="expires_at"
                label="Expires at"
                type="datetime-local"
                defaultValue={isoToColomboLocal(current?.expiresAt)}
                hint="Blank = never."
              />
            </div>
            <Checkbox name="is_pinned" label="Pin to the top" defaultChecked={current?.isPinned} />
            <div className="flex flex-wrap gap-3">
              <SubmitButton>{tr("Save announcement")}</SubmitButton>
              <Button asChild variant="ghost">
                <Link href="/admin/announcements">{tr("Cancel")}</Link>
              </Button>
            </div>
          </ActionForm>
        </Panel>
      )}

      <Panel title={`${items.length} announcements`}>
        {items.length === 0 ? (
          <EmptyNote>{tr("No announcements yet.")}</EmptyNote>
        ) : (
          <ul className="divide-y">
            {items.map((a) => (
              <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                <div className="max-w-xl">
                  <p className="font-semibold">
                    {a.isPinned && <Pin className="mr-1.5 inline size-4" aria-label="Pinned" />}
                    {a.titleEn} <StatusBadge status={a.status} />
                  </p>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {AUDIENCE_LABEL[a.audience] ?? a.audience}
                    {a.classId && `: ${className.get(a.classId) ?? ""}`}
                    {a.gradeId && `: ${gradeName.get(a.gradeId) ?? ""}`}
                    {a.publishAt && ` · from ${dateFormat.format(new Date(a.publishAt))}`}
                    {a.expiresAt && ` · until ${dateFormat.format(new Date(a.expiresAt))}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/admin/announcements?edit=${a.id}#form`}>{tr("Edit")}</Link>
                  </Button>
                  <ActionForm action={setAnnouncementPinned} compact>
                    <input type="hidden" name="id" value={a.id} />
                    <input type="hidden" name="pinned" value={a.isPinned ? "false" : "true"} />
                    <SubmitButton size="sm" variant="ghost">
                      {a.isPinned ? "Unpin" : "Pin"}
                    </SubmitButton>
                  </ActionForm>
                  <ActionForm action={deleteAnnouncement} compact>
                    <input type="hidden" name="id" value={a.id} />
                    <SubmitButton size="sm" variant="ghost" confirm="Delete this announcement?">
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
