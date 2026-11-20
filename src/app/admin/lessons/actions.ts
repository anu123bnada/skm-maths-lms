"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";

import { formValues, isUuid, type FormState } from "@/lib/admin/form";
import {
  actionContext,
  dbFailure,
  DENIED,
  INVALID,
  invalidFields,
  NOT_CHANGED,
} from "@/lib/admin/guard";
import {
  checkLessonFile,
  lessonFilePath,
  LESSON_BUCKET,
  pathBelongsToLesson,
  MAX_FILE_BYTES,
  startsWithPdfMagic,
  SIGNED_URL_SECONDS,
} from "@/lib/content/files";
import {
  parseFileResourceMeta,
  parseLesson,
  parseLinkResource,
  parseUnit,
} from "@/lib/content/validation";

/**
 * Teacher authoring actions. Each one re-checks the role (server actions are public
 * endpoints) and then writes as the signed-in staff member, so RLS and the storage
 * policy are checked again inside the database. No service-role client is used here.
 */

function refresh(): void {
  revalidatePath("/admin/lessons");
  revalidatePath("/student", "layout");
}

// --------------------------------------------------------------------- units

export async function saveUnit(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const id = values.id || null;
  if (id && !isUuid(id)) return INVALID;
  const parsed = parseUnit(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  if (id) {
    const { data, error } = await ctx.supabase
      .from("units")
      .update(parsed.data)
      .eq("id", id)
      .select("id");
    if (error) return dbFailure(error, values);
    if (!data?.length) return NOT_CHANGED;
  } else {
    const { error } = await ctx.supabase.from("units").insert(parsed.data);
    if (error) return dbFailure(error, values);
  }
  refresh();
  return { status: "success", message: id ? "Unit saved." : "Unit added." };
}

export async function deleteUnit(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;
  const id = formValues(formData).id;
  if (!isUuid(id)) return INVALID;
  // Lessons in the unit are kept; they just lose their unit.
  const { data, error } = await ctx.supabase.from("units").delete().eq("id", id).select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;
  refresh();
  return { status: "success", message: "Unit deleted." };
}

// ------------------------------------------------------------------- lessons

export async function saveLesson(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const id = values.id || null;
  if (id && !isUuid(id)) return INVALID;
  const parsed = parseLesson(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  if (id) {
    // The class and the publish state are not changed from this form.
    const { class_id: _classId, ...changes } = parsed.data;
    void _classId;
    const { data, error } = await ctx.supabase
      .from("lessons")
      .update(changes)
      .eq("id", id)
      .select("id");
    if (error) return dbFailure(error, values);
    if (!data?.length) return NOT_CHANGED;
  } else {
    // New lessons always start as drafts; publishing is a separate, checked step.
    const { error } = await ctx.supabase
      .from("lessons")
      .insert({ ...parsed.data, status: "draft" });
    if (error) return dbFailure(error, values);
  }
  refresh();
  return {
    status: "success",
    message: id ? "Lesson saved." : "Lesson created as a draft. Add resources, then publish.",
  };
}

const STATUSES = ["draft", "published", "archived"] as const;

/** Publishing workflow: draft -> published -> (draft | archived). Publishing needs a resource. */
export async function setLessonStatus(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const status = values.status as (typeof STATUSES)[number];
  if (!isUuid(values.id) || !STATUSES.includes(status)) return INVALID;

  if (status === "published") {
    const { count, error } = await ctx.supabase
      .from("lesson_resources")
      .select("id", { count: "exact", head: true })
      .eq("lesson_id", values.id);
    if (error) return dbFailure(error);
    if (!count) {
      return {
        status: "error",
        message: "Add at least one video, file or link before publishing this lesson.",
      };
    }
  }

  const { data, error } = await ctx.supabase
    .from("lessons")
    .update({ status })
    .eq("id", values.id)
    .select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;
  refresh();
  return {
    status: "success",
    message:
      status === "published"
        ? "Published. Students with access can now see it."
        : status === "draft"
          ? "Moved back to draft. Students can no longer see it."
          : "Archived.",
  };
}

export async function deleteLesson(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;
  const id = formValues(formData).id;
  if (!isUuid(id)) return INVALID;

  const { data: files } = await ctx.supabase
    .from("lesson_resources")
    .select("storage_path")
    .eq("lesson_id", id)
    .not("storage_path", "is", null);

  const { data, error } = await ctx.supabase.from("lessons").delete().eq("id", id).select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;

  const paths = (files ?? [])
    .map((f) => String(f.storage_path))
    .filter((p) => pathBelongsToLesson(p, id));
  if (paths.length) {
    const removed = await ctx.supabase.storage.from(LESSON_BUCKET).remove(paths);
    if (removed.error)
      console.error("[content] could not remove files of deleted lesson", removed.error);
  }
  refresh();
  return { status: "success", message: "Lesson deleted." };
}

// ----------------------------------------------------------------- resources

/** Video and link resources: create, or update when an id is present. */
export async function saveLinkResource(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const id = values.id || null;
  if (id && !isUuid(id)) return INVALID;
  const parsed = parseLinkResource(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  if (id) {
    const { lesson_id: _lessonId, ...changes } = parsed.data;
    void _lessonId;
    const { data, error } = await ctx.supabase
      .from("lesson_resources")
      .update(changes)
      .eq("id", id)
      .select("id");
    if (error) return dbFailure(error, values);
    if (!data?.length) return NOT_CHANGED;
  } else {
    const { error } = await ctx.supabase.from("lesson_resources").insert(parsed.data);
    if (error) return dbFailure(error, values);
  }
  refresh();
  return { status: "success", message: id ? "Saved." : "Added." };
}

export async function deleteResource(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;
  const id = formValues(formData).id;
  if (!isUuid(id)) return INVALID;

  const { data, error } = await ctx.supabase
    .from("lesson_resources")
    .delete()
    .eq("id", id)
    .select("lesson_id, storage_path");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;

  const { lesson_id, storage_path } = data[0] as { lesson_id: string; storage_path: string | null };
  if (storage_path && pathBelongsToLesson(storage_path, lesson_id)) {
    const removed = await ctx.supabase.storage.from(LESSON_BUCKET).remove([storage_path]);
    if (removed.error) console.error("[content] could not remove file", removed.error);
  }
  refresh();
  return { status: "success", message: "Removed." };
}

// -------------------------------------------------------------- file uploads
// Files go from the browser straight to Storage (PDFs can be larger than a server action may
// carry). Step 1 hands out a one-time upload link for a path the server chose; step 2 checks
// the uploaded object and only then creates the lesson_resources row.

export type UploadTicket = { ok: true; path: string; token: string } | { ok: false; error: string };

export async function prepareFileUpload(input: {
  lessonId: string;
  contentType: string;
  size: number;
}): Promise<UploadTicket> {
  const ctx = await actionContext("staff");
  if (!ctx) return { ok: false, error: DENIED.message ?? "Not allowed." };
  if (!isUuid(input?.lessonId)) return { ok: false, error: INVALID.message ?? "Not found." };

  const check = checkLessonFile({ type: String(input.contentType), size: Number(input.size) });
  if (!check.ok) return check;

  // The lesson must exist (and staff can see it) before a file is attached to it.
  const { data: lesson } = await ctx.supabase
    .from("lessons")
    .select("id")
    .eq("id", input.lessonId)
    .maybeSingle();
  if (!lesson) return { ok: false, error: INVALID.message ?? "Not found." };

  // The name is generated, never taken from the upload.
  const path = lessonFilePath(input.lessonId, randomUUID(), check.extension);
  const { data, error } = await ctx.supabase.storage
    .from(LESSON_BUCKET)
    .createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[content] could not create upload link", error);
    return { ok: false, error: "Could not start the upload. Please try again." };
  }
  return { ok: true, path, token: data.token };
}

export async function registerFileResource(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseFileResourceMeta(values);
  const path = values.storage_path ?? "";
  if (!parsed.ok) return invalidFields(parsed.errors, values);
  const { lessonId, kind, title, sortOrder } = parsed.data;
  if (!pathBelongsToLesson(path, lessonId)) return INVALID;

  const storage = ctx.supabase.storage.from(LESSON_BUCKET);
  const [folder, name] = path.split("/") as [string, string];
  const found = await storage.list(folder, { search: name, limit: 5 });
  const object = found.error ? undefined : found.data?.find((o) => o.name === name);
  if (!object) {
    return { status: "error", message: "The file did not finish uploading. Please try again." };
  }
  // The size the browser announced is not trusted: check the size Storage actually holds.
  const storedSize = Number((object.metadata as { size?: number } | null)?.size ?? 0);
  if (!storedSize || storedSize > MAX_FILE_BYTES) {
    await storage.remove([path]);
    return {
      status: "error",
      message: "The file is empty or larger than 50 MB. It was not saved.",
    };
  }

  // A file named .pdf must really be a PDF: read its first bytes through a short-lived link.
  if (path.endsWith(".pdf")) {
    const signed = await storage.createSignedUrl(path, SIGNED_URL_SECONDS);
    let isPdf = false;
    if (signed.data?.signedUrl) {
      try {
        const res = await fetch(signed.data.signedUrl, { headers: { Range: "bytes=0-4" } });
        // Read only the first bytes even if the server ignores Range and sends the whole file.
        const reader = res.body?.getReader();
        const first = reader ? (await reader.read()).value : undefined;
        await reader?.cancel();
        isPdf = res.ok && startsWithPdfMagic(first);
      } catch {
        isPdf = false;
      }
    }
    if (!isPdf) {
      await storage.remove([path]);
      return { status: "error", message: "That file is not a valid PDF. It was not saved." };
    }
  }

  const { error } = await ctx.supabase.from("lesson_resources").insert({
    lesson_id: lessonId,
    kind,
    title,
    storage_path: path,
    external_url: null,
    sort_order: sortOrder,
  });
  if (error) {
    await storage.remove([path]);
    return dbFailure(error, values);
  }
  refresh();
  return { status: "success", message: "File added." };
}
