"use server";

import { recomputePaperRanks } from "@/lib/admin/ranks";
import { formValues, isUuid, isValidDate, type FormState } from "@/lib/admin/form";
import {
  actionContext,
  dbFailure,
  DENIED,
  INVALID,
  invalidFields,
  NOT_CHANGED,
  refreshContent,
} from "@/lib/admin/guard";
import { notifyMarksCorrected, notifyMarksPublished } from "@/lib/guardian/notify";
import { parseResults } from "@/lib/admin/teaching";
import { listActiveRoster } from "@/lib/admin/teaching-data";

export async function saveResults(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseResults(values);
  if (!parsed.ok) {
    return parsed.errors.sheet
      ? { status: "error", message: parsed.errors.sheet, errors: parsed.errors, values }
      : invalidFields(parsed.errors, values);
  }
  const sheet = parsed.data;

  // Marks can only be entered for students with an active enrolment.
  const roster = await listActiveRoster(ctx.supabase, sheet.class_id);
  const allowed = new Set(roster.map((r) => r.id));
  if (sheet.entries.some((e) => !allowed.has(e.student_id))) {
    return {
      status: "error",
      message: "Some students are not actively enrolled in this class. Reload the sheet.",
    };
  }

  // What was already published before this save, to find real corrections afterwards.
  const before = await ctx.supabase
    .from("results")
    .select("student_id, marks, mark_status")
    .eq("class_id", sheet.class_id)
    .eq("title", sheet.title)
    .eq("exam_date", sheet.exam_date)
    .eq("is_published", true);
  const publishedBefore = new Map(
    (
      (before.data ?? []) as {
        student_id: string;
        marks: number | string | null;
        mark_status: string;
      }[]
    ).map((r) => [
      r.student_id,
      { marks: r.marks === null ? null : Number(r.marks), status: r.mark_status },
    ]),
  );

  const { error } = await ctx.supabase.from("results").upsert(
    sheet.entries.map((e) => ({
      class_id: sheet.class_id,
      student_id: e.student_id,
      title: sheet.title,
      exam_date: sheet.exam_date,
      exam_kind: sheet.exam_kind,
      assessment_type: sheet.assessment_type,
      topic: sheet.topic,
      marks: e.marks,
      mark_status: e.status,
      teacher_feedback: e.feedback,
      max_marks: sheet.max_marks,
      pass_marks: sheet.pass_marks,
      is_published: sheet.is_published,
      entered_by: ctx.profile.id,
    })),
    { onConflict: "student_id,class_id,title,exam_date" },
  );
  if (error) return dbFailure(error, values);
  await recomputePaperRanks(ctx.supabase, {
    classId: sheet.class_id,
    title: sheet.title,
    examDate: sheet.exam_date,
  });
  refreshContent();
  if (sheet.is_published) {
    await announcePublished(sheet.class_id, sheet.title, sheet.exam_date, ctx.profile.id);
    // Only students whose already-published mark or status really changed get a correction notice.
    const corrected = sheet.entries
      .filter((e) => {
        const old = publishedBefore.get(e.student_id);
        return old !== undefined && (old.marks !== e.marks || old.status !== e.status);
      })
      .map((e) => e.student_id);
    if (corrected.length > 0) {
      await announceCorrected(
        sheet.class_id,
        sheet.title,
        sheet.exam_date,
        ctx.profile.id,
        corrected,
      );
    }
  }
  return {
    status: "success",
    message: `Saved ${sheet.entries.length} results${sheet.is_published ? " and published them" : " (not visible to students yet)"}.`,
  };
}

/** Publish or hide every result of one exam. */
export async function setExamPublished(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const v = formValues(formData);
  if (
    !isUuid(v.class_id) ||
    !v.title ||
    v.title.length > 120 ||
    !isValidDate(v.exam_date ?? "") ||
    !["true", "false"].includes(v.publish ?? "")
  ) {
    return INVALID;
  }
  const publish = v.publish === "true";
  const { data, error } = await ctx.supabase
    .from("results")
    .update({ is_published: publish })
    .eq("class_id", v.class_id)
    .eq("title", v.title)
    .eq("exam_date", v.exam_date!)
    .select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;
  await recomputePaperRanks(ctx.supabase, {
    classId: v.class_id!,
    title: v.title!,
    examDate: v.exam_date!,
  });
  refreshContent();
  if (publish) await announcePublished(v.class_id!, v.title, v.exam_date!, ctx.profile.id);
  return {
    status: "success",
    message: publish ? "Results published to students." : "Results hidden from students.",
  };
}

/**
 * Tell guardians (through the outbox, consent permitting) that results were published. Runs only
 * after the publish itself succeeded and can never fail or undo it: problems are logged and ignored.
 */
async function announcePublished(
  classId: string,
  title: string,
  examDate: string,
  staffId: string,
) {
  try {
    await notifyMarksPublished({ classId, title, examDate, createdBy: staffId });
  } catch (error) {
    console.error("[admin] guardian notification step failed", error);
  }
}

/** Same rules as announcePublished, for students whose already-published marks were edited. */
async function announceCorrected(
  classId: string,
  title: string,
  examDate: string,
  staffId: string,
  studentIds: string[],
) {
  try {
    await notifyMarksCorrected({ classId, title, examDate, createdBy: staffId, studentIds });
  } catch (error) {
    console.error("[admin] guardian correction step failed", error);
  }
}
