"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { formValues, isUuid, type FormState } from "@/lib/admin/form";
import {
  actionContext,
  dbFailure,
  DENIED,
  INVALID,
  invalidFields,
  NOT_CHANGED,
} from "@/lib/admin/guard";
import { practiceErrorCode } from "@/lib/practice/errors";
import {
  parseMark,
  parsePaper,
  parseQuestion,
  parseTopic,
  STATUSES,
  type Status,
} from "@/lib/practice/validation";

/**
 * Staff server actions for the Practice Hub. Every action re-checks the staff role (server
 * actions are public endpoints) and writes through the signed-in user's client, so RLS decides
 * again inside the database. Nothing here can mark an MCQ: that is the database's job alone.
 */

const PUBLISH_PROBLEMS: Record<string, string> = {
  practice_question_not_ready:
    "A multiple-choice question needs at least two options and a correct answer before it can be published.",
  practice_question_live:
    "This question is published. Unpublish it first, then change its options or answer.",
};

function practiceFailure(
  error: { code?: string; message?: string },
  values?: Record<string, string>,
): FormState {
  const code = practiceErrorCode(error);
  const message = PUBLISH_PROBLEMS[code];
  if (message) {
    console.error("[practice-admin] rejected", code);
    return { status: "error", message, values };
  }
  return dbFailure(error, values);
}

function refresh() {
  revalidatePath("/admin/practice", "layout");
  revalidatePath("/student/practice", "layout");
}

// -------------------------------------------------------------- topics, papers

async function saveSimple(
  table: "practice_topics" | "practice_papers",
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
    // A topic or paper cannot move to another grade once questions use it (the database refuses).
    const { data, error } = await ctx.supabase
      .from(table)
      .update(parsed.data)
      .eq("id", id)
      .select("id");
    if (error) return practiceFailure(error, values);
    if (!data?.length) return NOT_CHANGED;
  } else {
    const { error } = await ctx.supabase.from(table).insert(parsed.data);
    if (error) return practiceFailure(error, values);
  }
  refresh();
  return { status: "success", message: id ? messages.updated : messages.created };
}

export async function saveTopic(_state: FormState, formData: FormData) {
  return saveSimple("practice_topics", formData, parseTopic, {
    created: "Topic added.",
    updated: "Saved.",
  });
}

export async function savePaper(_state: FormState, formData: FormData) {
  return saveSimple("practice_papers", formData, parsePaper, {
    created: "Paper added.",
    updated: "Saved.",
  });
}

// ------------------------------------------------------------------- questions

/**
 * Creates or updates a question together with its options and answer key.
 *
 * Order matters because the database refuses to leave a published question unanswerable:
 * the content is written first and the publish status last, so a failed publish leaves a
 * saved draft and an unchanged live question.
 */
export async function saveQuestion(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;
  const { supabase, profile } = ctx;

  const values = formValues(formData);
  const id = values.id || null;
  if (id && !isUuid(id)) return INVALID;

  const parsed = parseQuestion(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);
  const { question, options, key, status } = parsed.data;

  // The topic and paper must belong to the question's grade. Say so in plain words
  // instead of leaving it to a foreign-key error.
  const [topic, paper] = await Promise.all([
    supabase.from("practice_topics").select("grade_id").eq("id", question.topic_id!).maybeSingle(),
    question.paper_id
      ? supabase
          .from("practice_papers")
          .select("grade_id")
          .eq("id", question.paper_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (topic.error || paper.error) return dbFailure(topic.error ?? paper.error, values);
  if (!topic.data) return invalidFields({ topic_id: "That topic no longer exists." }, values);
  if (topic.data.grade_id !== question.grade_id) {
    return invalidFields({ topic_id: "This topic belongs to a different grade." }, values);
  }
  if (question.paper_id && paper.data?.grade_id !== question.grade_id) {
    return invalidFields({ paper_id: "This paper belongs to a different grade." }, values);
  }

  // 1. The question row (never changes status here; new questions start as drafts).
  let questionId = id;
  if (id) {
    const { data, error } = await supabase
      .from("practice_questions")
      .update(question)
      .eq("id", id)
      .select("id");
    if (error) return practiceFailure(error, values);
    if (!data?.length) return NOT_CHANGED;
  } else {
    const { data, error } = await supabase
      .from("practice_questions")
      .insert({ ...question, status: "draft", created_by: profile.id })
      .select("id")
      .single();
    if (error) return practiceFailure(error, values);
    questionId = String(data.id);
  }
  if (!questionId) return INVALID;

  // 2. Options: upsert by label. Cleared labels are removed only after the key is updated,
  //    so changing the correct answer and deleting the old one in one edit works on a live question.
  if (question.kind === "mcq") {
    const { error: upsertError } = await supabase.from("practice_options").upsert(
      options.map((o) => ({ ...o, question_id: questionId })),
      { onConflict: "question_id,label" },
    );
    if (upsertError) return practiceFailure(upsertError, values);
  }

  // 3. Answer key.
  let correctOptionId: string | null = null;
  if (question.kind === "mcq") {
    const { data: stored, error } = await supabase
      .from("practice_options")
      .select("id")
      .eq("question_id", questionId)
      .eq("label", key.correct_label!)
      .maybeSingle();
    if (error || !stored) return dbFailure(error ?? { code: "23503" }, values);
    correctOptionId = String(stored.id);
  }
  const { error: keyError } = await supabase.from("practice_answer_keys").upsert(
    {
      question_id: questionId,
      correct_option_id: correctOptionId,
      explanation_en: key.explanation_en,
      explanation_si: key.explanation_si,
      model_answer_en: key.model_answer_en,
      model_answer_si: key.model_answer_si,
    },
    { onConflict: "question_id" },
  );
  if (keyError) return practiceFailure(keyError, values);

  // Now remove options that were cleared in the form.
  const prune = supabase.from("practice_options").delete().eq("question_id", questionId);
  const { error: pruneError } =
    question.kind === "mcq"
      ? await prune.not("label", "in", `(${options.map((o) => o.label).join(",")})`)
      : await prune;
  if (pruneError) return practiceFailure(pruneError, values);

  // 4. Status last.
  const { error: statusError } = await supabase
    .from("practice_questions")
    .update({ status })
    .eq("id", questionId);
  if (statusError) {
    return {
      ...practiceFailure(statusError, values),
      message: `Saved as a draft, but not published. ${PUBLISH_PROBLEMS[practiceErrorCode(statusError)] ?? "The change could not be saved."}`,
    };
  }

  refresh();
  if (!id) redirect(`/admin/practice/questions/${questionId}?created=1`);
  return { status: "success", message: "Saved." };
}

/** Publish, unpublish or archive from a list, without opening the editor. */
export async function setQuestionStatus(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;
  const values = formValues(formData);
  const status = values.status as Status;
  if (!isUuid(values.id) || !(STATUSES as readonly string[]).includes(status)) return INVALID;

  const { data, error } = await ctx.supabase
    .from("practice_questions")
    .update({ status })
    .eq("id", values.id)
    .select("id");
  if (error) return practiceFailure(error);
  if (!data?.length) return NOT_CHANGED;
  refresh();
  return { status: "success", message: status === "published" ? "Published." : "Updated." };
}

/** Only a question nobody has attempted can be deleted; otherwise archive it. */
export async function deleteQuestion(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;
  const id = formValues(formData).id;
  if (!isUuid(id)) return INVALID;

  const { data, error } = await ctx.supabase
    .from("practice_questions")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) {
    return error.code === "23503"
      ? {
          status: "error",
          message:
            "Students have attempted this question, so it cannot be deleted. Archive it instead.",
        }
      : practiceFailure(error);
  }
  if (!data?.length) return NOT_CHANGED;
  refresh();
  redirect("/admin/practice/questions");
}

// --------------------------------------------------------------------- marking

/** A teacher marks one written answer. The marks come from a person, never from this code. */
export async function markWrittenAnswer(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;
  const values = formValues(formData);
  const max = Number(values.max);
  if (!Number.isFinite(max) || max <= 0) return INVALID;

  const parsed = parseMark(values, max);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  const { error } = await ctx.supabase.rpc("practice_mark_answer", {
    p_answer_id: parsed.data.answer_id,
    p_marks: parsed.data.marks,
  });
  if (error) {
    const code = practiceErrorCode(error);
    if (code === "practice_bad_marks")
      return invalidFields({ marks: `Marks must be between 0 and ${max}.` }, values);
    return dbFailure(error, values);
  }
  refresh();
  return { status: "success", message: "Marked." };
}
