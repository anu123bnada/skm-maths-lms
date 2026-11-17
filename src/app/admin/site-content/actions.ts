"use server";

import { randomUUID } from "node:crypto";

import { formValues, isUuid, type FormState } from "@/lib/admin/form";
import {
  actionContext,
  dbFailure,
  DENIED,
  INVALID,
  invalidFields,
  NOT_CHANGED,
  refreshContent,
} from "@/lib/admin/guard";
import {
  parseFaq,
  parseGalleryItem,
  parseTestimonial,
  validateImage,
} from "@/lib/admin/validation";

type Table = "faqs" | "testimonials" | "gallery_items";

/** Insert when there is no id, update when there is one. */
async function save(
  table: Table,
  formData: FormData,
  parse: (
    values: Record<string, string>,
  ) => { ok: true; data: Record<string, unknown> } | { ok: false; errors: Record<string, string> },
  messages: { created: string; updated: string },
): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const id = values.id || null;
  if (id && !isUuid(id)) return INVALID;

  const parsed = parse(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  if (id) {
    const { data, error } = await ctx.supabase
      .from(table)
      .update(parsed.data)
      .eq("id", id)
      .select("id");
    if (error) return dbFailure(error, values);
    if (!data?.length) return NOT_CHANGED;
  } else {
    const { error } = await ctx.supabase.from(table).insert(parsed.data);
    if (error) return dbFailure(error, values);
  }
  refreshContent();
  return { status: "success", message: id ? messages.updated : messages.created };
}

async function remove(table: Table, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const id = formValues(formData).id;
  if (!isUuid(id)) return INVALID;

  const { data, error } = await ctx.supabase.from(table).delete().eq("id", id).select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;
  refreshContent();
  return { status: "success", message: "Deleted." };
}

// --------------------------------------------------------------------- FAQs

export async function saveFaq(_state: FormState, formData: FormData) {
  return save("faqs", formData, parseFaq, { created: "Question added.", updated: "Saved." });
}

export async function deleteFaq(_state: FormState, formData: FormData) {
  return remove("faqs", formData);
}

// ------------------------------------------------------------- testimonials

export async function saveTestimonial(_state: FormState, formData: FormData) {
  return save("testimonials", formData, parseTestimonial, {
    created: "Testimonial added.",
    updated: "Saved.",
  });
}

export async function deleteTestimonial(_state: FormState, formData: FormData) {
  return remove("testimonials", formData);
}

// ------------------------------------------------------------------ gallery

export async function uploadGalleryItem(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseGalleryItem(values);
  const file = formData.get("image");
  const image = validateImage(file instanceof File ? file : null);
  if (!parsed.ok || !image.ok) {
    return invalidFields(
      { ...(parsed.ok ? {} : parsed.errors), ...(image.ok ? {} : { image: image.error }) },
      values,
    );
  }

  // The name is generated, never taken from the upload, so it cannot clash or traverse paths.
  const path = `gallery/${randomUUID()}.${image.extension}`;
  const upload = await ctx.supabase.storage
    .from("public-media")
    .upload(path, file as File, { contentType: (file as File).type, upsert: false });
  if (upload.error) {
    console.error("[admin] gallery upload failed", upload.error);
    return {
      status: "error",
      message: "The photo could not be uploaded. Please try again.",
      values,
    };
  }

  const { error } = await ctx.supabase
    .from("gallery_items")
    .insert({ ...parsed.data, image_path: path });
  if (error) {
    // Do not leave an orphaned file behind.
    await ctx.supabase.storage.from("public-media").remove([path]);
    return dbFailure(error, values);
  }
  refreshContent();
  return { status: "success", message: "Photo added." };
}

export async function updateGalleryItem(_state: FormState, formData: FormData) {
  return save("gallery_items", formData, parseGalleryItem, {
    created: "Added.",
    updated: "Saved.",
  });
}

export async function deleteGalleryItem(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const id = formValues(formData).id;
  if (!isUuid(id)) return INVALID;

  const { data, error } = await ctx.supabase
    .from("gallery_items")
    .delete()
    .eq("id", id)
    .select("image_path");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;

  const path = data[0]?.image_path;
  if (typeof path === "string" && path) {
    const removed = await ctx.supabase.storage.from("public-media").remove([path]);
    if (removed.error) console.error("[admin] could not remove gallery file", path, removed.error);
  }
  refreshContent();
  return { status: "success", message: "Deleted." };
}
