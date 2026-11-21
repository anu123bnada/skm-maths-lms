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
import { FileUploadForm } from "@/components/content/file-upload-form";
import { monthInputValue } from "@/lib/content/access";
import {
  listClassesForContent,
  listLessonsForAdmin,
  listUnits,
  type AdminLesson,
  type AdminUnit,
} from "@/lib/content/admin";
import { isUuid } from "@/lib/admin/form";
import { requirePortal } from "@/lib/auth/session";

import {
  deleteLesson,
  deleteResource,
  deleteUnit,
  saveLesson,
  saveLinkResource,
  saveUnit,
  setLessonStatus,
} from "./actions";

export const metadata: Metadata = { title: "Lessons" };

const KIND_LABEL = { video: "Video", pdf: "PDF", worksheet: "Worksheet", link: "Link" } as const;

function LessonFields({
  lesson,
  classId,
  units,
}: {
  lesson?: AdminLesson;
  classId: string;
  units: AdminUnit[];
}) {
  return (
    <>
      {lesson ? (
        <input type="hidden" name="id" value={lesson.id} />
      ) : (
        <input type="hidden" name="class_id" value={classId} />
      )}
      {lesson && <input type="hidden" name="class_id" value={lesson.classId} />}
      <Pair>
        <Field
          name="title_en"
          label="Title (English)"
          required
          maxLength={200}
          defaultValue={lesson?.titleEn}
        />
        <Field
          name="title_si"
          label="Title (Sinhala)"
          lang="si"
          required
          maxLength={200}
          defaultValue={lesson?.titleSi}
        />
      </Pair>
      <Pair>
        <TextArea
          name="summary_en"
          label="Summary (English)"
          rows={3}
          maxLength={2000}
          defaultValue={lesson?.summaryEn ?? ""}
        />
        <TextArea
          name="summary_si"
          label="Summary (Sinhala)"
          lang="si"
          rows={3}
          maxLength={2000}
          defaultValue={lesson?.summarySi ?? ""}
        />
      </Pair>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field
          name="billing_month"
          label="Month it belongs to"
          type="month"
          required
          defaultValue={lesson ? monthInputValue(lesson.billingMonth) : undefined}
          hint="Students unlock it when this month's fee is paid."
        />
        <Select
          name="unit_id"
          label="Unit"
          placeholder="No unit"
          defaultValue={lesson?.unitId ?? ""}
          options={units.map((u) => ({ value: u.id, label: `${u.unitNo}. ${u.titleEn}` }))}
        />
        <Field
          name="sort_order"
          label="Order"
          type="number"
          inputMode="numeric"
          defaultValue={String(lesson?.sortOrder ?? 0)}
          hint="Lower comes first."
        />
      </div>
      <Checkbox
        name="is_free_preview"
        label="Free preview (any signed-in student can open it once published)"
        defaultChecked={lesson?.isFreePreview ?? false}
      />
    </>
  );
}

function LessonCard({
  lesson,
  classId,
  units,
}: {
  lesson: AdminLesson;
  classId: string;
  units: AdminUnit[];
}) {
  return (
    <li>
      <details className="rounded-xl border">
        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3">
          <span className="font-semibold">
            {lesson.titleEn}
            <span className="text-muted-foreground ml-2 text-sm font-normal">
              {monthInputValue(lesson.billingMonth)} · {lesson.resources.length} resource
              {lesson.resources.length === 1 ? "" : "s"}
              {lesson.isFreePreview ? " · free preview" : ""}
            </span>
          </span>
          <StatusBadge status={lesson.status} />
        </summary>

        <div className="space-y-8 border-t p-4">
          <div className="flex flex-wrap items-center gap-3">
            {lesson.status !== "published" && (
              <ActionForm action={setLessonStatus} compact>
                <input type="hidden" name="id" value={lesson.id} />
                <input type="hidden" name="status" value="published" />
                <SubmitButton size="sm">Publish</SubmitButton>
              </ActionForm>
            )}
            {lesson.status === "published" && (
              <ActionForm action={setLessonStatus} compact>
                <input type="hidden" name="id" value={lesson.id} />
                <input type="hidden" name="status" value="draft" />
                <SubmitButton size="sm" variant="outline" confirm="Hide this lesson from students?">
                  Unpublish
                </SubmitButton>
              </ActionForm>
            )}
            {lesson.status !== "archived" && (
              <ActionForm action={setLessonStatus} compact>
                <input type="hidden" name="id" value={lesson.id} />
                <input type="hidden" name="status" value="archived" />
                <SubmitButton size="sm" variant="ghost">
                  Archive
                </SubmitButton>
              </ActionForm>
            )}
          </div>

          <ActionForm action={saveLesson}>
            <LessonFields lesson={lesson} classId={classId} units={units} />
            <SubmitButton>Save lesson</SubmitButton>
          </ActionForm>

          <section aria-label="Resources">
            <h3 className="font-bold">Resources</h3>
            {lesson.resources.length === 0 ? (
              <p className="text-muted-foreground mt-2 text-sm">
                Nothing yet. A lesson needs at least one resource before it can be published.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {lesson.resources.map((r) => (
                  <li key={r.id} className="rounded-xl border p-3">
                    {r.hasFile ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm">
                          <span className="font-semibold">{r.title}</span>{" "}
                          <span className="text-muted-foreground">
                            · {KIND_LABEL[r.kind]} · private file
                          </span>
                        </p>
                        <ActionForm action={deleteResource} compact>
                          <input type="hidden" name="id" value={r.id} />
                          <SubmitButton
                            size="sm"
                            variant="ghost"
                            confirm="Delete this file permanently?"
                          >
                            Delete
                          </SubmitButton>
                        </ActionForm>
                      </div>
                    ) : (
                      <>
                        <ActionForm action={saveLinkResource}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="lesson_id" value={lesson.id} />
                          <input type="hidden" name="kind" value={r.kind} />
                          <div className="grid gap-4 sm:grid-cols-2">
                            <Field
                              name="title"
                              label={`${KIND_LABEL[r.kind]} title`}
                              required
                              maxLength={160}
                              defaultValue={r.title}
                            />
                            <Field
                              name="url"
                              label={r.kind === "video" ? "YouTube or Vimeo link" : "Link"}
                              type="url"
                              required
                              defaultValue={r.externalUrl ?? ""}
                            />
                          </div>
                          <SubmitButton size="sm" variant="outline">
                            Save
                          </SubmitButton>
                        </ActionForm>
                        <ActionForm action={deleteResource} compact className="mt-2">
                          <input type="hidden" name="id" value={r.id} />
                          <SubmitButton size="sm" variant="ghost" confirm="Remove this resource?">
                            Remove
                          </SubmitButton>
                        </ActionForm>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section
            aria-label="Add a recording or link"
            className="rounded-xl border border-dashed p-4"
          >
            <h3 className="font-bold">Add a recording or link</h3>
            <p className="text-muted-foreground mt-1 mb-4 text-sm">
              Upload the recording to YouTube (unlisted) or Vimeo first, then paste its link. Only
              those two hosts are accepted.
            </p>
            <p className="bg-secondary mb-4 rounded-xl p-3 text-sm">
              <strong>Videos are not access-controlled.</strong> The website only shows a video to
              students who may open the lesson, but anyone who has the video link can watch it. PDFs
              and worksheets are protected; videos are not. For a paid recording use Vimeo with
              embedding restricted to your website&rsquo;s domain.
            </p>
            <ActionForm action={saveLinkResource}>
              <input type="hidden" name="lesson_id" value={lesson.id} />
              <div className="grid gap-4 sm:grid-cols-3">
                <Select
                  name="kind"
                  label="Type"
                  required
                  defaultValue="video"
                  options={[
                    { value: "video", label: "Video recording" },
                    { value: "link", label: "Other link" },
                  ]}
                />
                <Field
                  name="title"
                  label="Title"
                  required
                  maxLength={160}
                  className="sm:col-span-2"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field
                  name="url"
                  label="Link"
                  type="url"
                  required
                  className="sm:col-span-2"
                  placeholder="https://"
                />
                <Field
                  name="duration_minutes"
                  label="Length (minutes)"
                  type="number"
                  inputMode="numeric"
                  min={0}
                />
              </div>
              <SubmitButton>Add</SubmitButton>
            </ActionForm>
          </section>

          <section aria-label="Upload a file" className="rounded-xl border border-dashed p-4">
            <h3 className="font-bold">Upload a PDF or worksheet</h3>
            <p className="text-muted-foreground mt-1 mb-4 text-sm">
              Files are stored privately. Students open them only through a protected link after
              their access is checked.
            </p>
            <FileUploadForm lessonId={lesson.id} />
          </section>

          <ActionForm action={deleteLesson} compact>
            <input type="hidden" name="id" value={lesson.id} />
            <SubmitButton
              size="sm"
              variant="ghost"
              confirm="Delete this lesson, its resources and uploaded files? Student progress is lost too."
            >
              Delete lesson
            </SubmitButton>
          </ActionForm>
        </div>
      </details>
    </li>
  );
}

export default async function AdminLessonsPage({
  searchParams,
}: {
  searchParams: Promise<{ class?: string }>;
}) {
  await requirePortal("admin");
  const { class: classParam } = await searchParams;
  const classes = await listClassesForContent();
  const selected = classes.find((c) => c.id === classParam && isUuid(classParam)) ?? null;

  const [lessons, units] = selected
    ? await Promise.all([listLessonsForAdmin(selected.id), listUnits(selected.gradeId)])
    : [[], []];

  return (
    <div>
      <AdminHeader
        title="Lessons"
        description="Units, lessons, recordings and files for each class. New lessons start as drafts; students see a lesson only after you publish it and only when their access allows."
      />

      <Panel title="Choose a class">
        {classes.length === 0 ? (
          <EmptyNote>No classes yet. Create a class first.</EmptyNote>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {classes.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/admin/lessons?class=${c.id}`}
                  aria-current={selected?.id === c.id ? "page" : undefined}
                  className={`inline-flex rounded-full border px-4 py-2 text-sm font-semibold ${selected?.id === c.id ? "bg-primary text-primary-foreground" : "hover:bg-secondary"}`}
                >
                  {c.label}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {selected && (
        <>
          <Panel
            title={`Units for ${selected.gradeLevel ? `Grade ${selected.gradeLevel}` : "this grade"}`}
            description="Units group lessons by syllabus topic and are shared by every class of the grade."
            className="mt-6"
          >
            {units.length > 0 && (
              <ul className="mb-6 space-y-3">
                {units.map((u) => (
                  <li key={u.id}>
                    <details className="rounded-xl border">
                      <summary className="cursor-pointer px-4 py-3 font-semibold">
                        {u.unitNo}. {u.titleEn}
                        <span className="text-muted-foreground ml-2 text-sm font-normal" lang="si">
                          {u.titleSi}
                        </span>
                      </summary>
                      <div className="space-y-3 border-t p-4">
                        <ActionForm action={saveUnit}>
                          <input type="hidden" name="id" value={u.id} />
                          <input type="hidden" name="grade_id" value={u.gradeId} />
                          <div className="grid gap-4 sm:grid-cols-4">
                            <Field
                              name="unit_no"
                              label="No."
                              type="number"
                              required
                              min={1}
                              defaultValue={String(u.unitNo)}
                            />
                            <Field
                              name="title_en"
                              label="Title (English)"
                              required
                              maxLength={160}
                              defaultValue={u.titleEn}
                            />
                            <Field
                              name="title_si"
                              label="Title (Sinhala)"
                              lang="si"
                              required
                              maxLength={160}
                              defaultValue={u.titleSi}
                            />
                            <Field
                              name="term"
                              label="Term (1-3)"
                              type="number"
                              min={1}
                              max={3}
                              defaultValue={u.term ? String(u.term) : ""}
                            />
                          </div>
                          <SubmitButton size="sm">Save unit</SubmitButton>
                        </ActionForm>
                        <ActionForm action={deleteUnit} compact>
                          <input type="hidden" name="id" value={u.id} />
                          <SubmitButton
                            size="sm"
                            variant="ghost"
                            confirm="Delete this unit? Its lessons stay, without a unit."
                          >
                            Delete unit
                          </SubmitButton>
                        </ActionForm>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
            <h3 className="font-bold">Add a unit</h3>
            <ActionForm action={saveUnit} className="mt-3">
              <input type="hidden" name="grade_id" value={selected.gradeId} />
              <div className="grid gap-4 sm:grid-cols-4">
                <Field
                  name="unit_no"
                  label="No."
                  type="number"
                  required
                  min={1}
                  defaultValue={String(units.length + 1)}
                />
                <Field name="title_en" label="Title (English)" required maxLength={160} />
                <Field name="title_si" label="Title (Sinhala)" lang="si" required maxLength={160} />
                <Field name="term" label="Term (1-3)" type="number" min={1} max={3} />
              </div>
              <SubmitButton>Add unit</SubmitButton>
            </ActionForm>
          </Panel>

          <Panel title={`Lessons (${lessons.length})`} className="mt-6">
            {lessons.length === 0 ? (
              <EmptyNote>No lessons for this class yet.</EmptyNote>
            ) : (
              <ul className="space-y-3">
                {lessons.map((lesson) => (
                  <LessonCard key={lesson.id} lesson={lesson} classId={selected.id} units={units} />
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Add a lesson" className="mt-6">
            <ActionForm action={saveLesson}>
              <LessonFields classId={selected.id} units={units} />
              <SubmitButton>Create draft lesson</SubmitButton>
            </ActionForm>
          </Panel>
        </>
      )}
    </div>
  );
}
