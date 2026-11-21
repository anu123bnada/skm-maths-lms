"use server";

import { formValues, type DbError, type FormState } from "@/lib/admin/form";
import {
  actionContext,
  dbFailure,
  DENIED,
  INVALID,
  invalidFields,
  refreshContent,
} from "@/lib/admin/guard";
import {
  highlightToStored,
  MAX_HIGHLIGHTS,
  MAX_RESOURCES,
  parseHighlight,
  parseResource,
  parseSiteInfo,
  removeAt,
  resourceToStored,
} from "@/lib/admin/validation";
import { parseBankForm, parseQualificationsForm } from "@/lib/admin/teaching";
import { parseHighlights, parseResources } from "@/lib/public-content";

// `site_settings` is admin-only for writes (`site_settings_admin_all` policy).

type Ctx = NonNullable<Awaited<ReturnType<typeof actionContext>>>;

/** Upserts a public setting, or deletes it when `value` is null (the site then shows its placeholder). */
async function writeSetting(ctx: Ctx, key: string, value: unknown) {
  if (value === null || value === undefined) {
    return ctx.supabase.from("site_settings").delete().eq("key", key);
  }
  return ctx.supabase
    .from("site_settings")
    .upsert({ key, value, is_public: true, updated_by: ctx.profile.id }, { onConflict: "key" });
}

async function readSetting(ctx: Ctx, key: string): Promise<{ value: unknown; error: DbError }> {
  const { data, error } = await ctx.supabase
    .from("site_settings")
    .select("value")
    .eq("key", key)
    .maybeSingle();
  return { value: data?.value ?? null, error };
}

export async function saveSiteInfo(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseSiteInfo(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  for (const change of parsed.data) {
    const { error } = await writeSetting(ctx, change.key, change.value);
    if (error) return dbFailure(error, values);
  }
  refreshContent();
  return {
    status: "success",
    message: "Saved. Empty fields show as “to be added” on the website.",
  };
}

/**
 * Bank-transfer details for student payments. Stored with is_public = false so the
 * public `site_settings_public_select` policy can never return them; only admins
 * (and the signed-in students' payment page, through the server) read this row.
 */
export async function saveBankDetails(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseBankForm(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  const { error } = await ctx.supabase.from("site_settings").upsert(
    {
      key: "payments.bank_details",
      value: parsed.data,
      is_public: false,
      updated_by: ctx.profile.id,
    },
    { onConflict: "key" },
  );
  if (error) return dbFailure(error, values);
  refreshContent();
  return {
    status: "success",
    message: "Bank details saved. Students will see them on their payments page.",
  };
}

/** Qualifications for the public About page. Empty list removes the row (site shows its note). */
export async function saveQualifications(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseQualificationsForm(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  const { error } = await writeSetting(
    ctx,
    "teacher.qualifications",
    parsed.data.length ? parsed.data : null,
  );
  if (error) return dbFailure(error, values);
  refreshContent();
  return { status: "success", message: "Qualifications saved." };
}

// --------------------------------------------------------------- highlights

export async function addHighlight(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseHighlight(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  const current = await readSetting(ctx, "results.highlights");
  if (current.error) return dbFailure(current.error, values);
  const list = parseHighlights(current.value).map(highlightToStored);
  if (list.length >= MAX_HIGHLIGHTS) {
    return {
      status: "error",
      message: `At most ${MAX_HIGHLIGHTS} figures. Remove one first.`,
      values,
    };
  }

  const { error } = await writeSetting(ctx, "results.highlights", [...list, parsed.data]);
  if (error) return dbFailure(error, values);
  refreshContent();
  return { status: "success", message: "Result figure added." };
}

export async function removeHighlight(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return DENIED;

  const current = await readSetting(ctx, "results.highlights");
  if (current.error) return dbFailure(current.error);
  const next = removeAt(
    parseHighlights(current.value).map(highlightToStored),
    Number(formValues(formData).index),
  );
  if (!next) return INVALID;

  const { error } = await writeSetting(ctx, "results.highlights", next.length ? next : null);
  if (error) return dbFailure(error);
  refreshContent();
  return { status: "success", message: "Removed." };
}

// ---------------------------------------------------------------- resources

export async function addResource(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseResource(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  const current = await readSetting(ctx, "resources.free");
  if (current.error) return dbFailure(current.error, values);
  const list = parseResources(current.value).map(resourceToStored);
  if (list.length >= MAX_RESOURCES) {
    return { status: "error", message: `At most ${MAX_RESOURCES} resources.`, values };
  }

  const { error } = await writeSetting(ctx, "resources.free", [...list, parsed.data]);
  if (error) return dbFailure(error, values);
  refreshContent();
  return { status: "success", message: "Resource added." };
}

export async function removeResource(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return DENIED;

  const current = await readSetting(ctx, "resources.free");
  if (current.error) return dbFailure(current.error);
  const next = removeAt(
    parseResources(current.value).map(resourceToStored),
    Number(formValues(formData).index),
  );
  if (!next) return INVALID;

  const { error } = await writeSetting(ctx, "resources.free", next.length ? next : null);
  if (error) return dbFailure(error);
  refreshContent();
  return { status: "success", message: "Removed." };
}
