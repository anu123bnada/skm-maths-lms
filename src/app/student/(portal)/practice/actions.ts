"use server";

import { redirect } from "next/navigation";

import { formValues, isUuid } from "@/lib/admin/form";
import { practiceErrorCode } from "@/lib/practice/errors";
import { parseStart } from "@/lib/practice/validation";
import { createClient } from "@/lib/supabase/server";
import { requireStudent } from "@/lib/student/session";

/**
 * Server actions for the student Practice Hub. Each one re-checks that the caller is a
 * registered student (server actions are public endpoints), then calls a database function
 * that checks ownership, status and the time limit again. The browser never writes a mark.
 */

export type SaveResult = { ok: true } | { ok: false; error: string };

/** Starts a quiz or paper (or resumes the open one) and opens it. */
export async function startPractice(formData: FormData): Promise<void> {
  await requireStudent();
  const parsed = parseStart(formValues(formData));
  if (!parsed.ok) redirect("/student/practice?error=practice_bad_request");

  const { scope, topic_id, paper_id, count, difficulty, minutes } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("practice_start_attempt", {
    p_scope: scope,
    p_topic_id: topic_id,
    p_paper_id: paper_id,
    p_count: count,
    p_difficulty: difficulty,
    // A paper's time limit is set by the paper; the database ignores this for papers.
    p_minutes: scope === "topic" ? minutes : null,
  });
  if (error || !data) {
    if (error && practiceErrorCode(error) === "unknown")
      console.error("[practice] start failed", error);
    redirect(`/student/practice?error=${practiceErrorCode(error)}`);
  }
  const attempt = Array.isArray(data) ? data[0] : data;
  redirect(`/student/practice/attempt/${String((attempt as { id: string }).id)}`);
}

/** Saves one answer. Called from the quiz as the student answers; rejected after the deadline. */
export async function savePracticeAnswer(input: {
  attemptId: string;
  questionId: string;
  optionId?: string | null;
  text?: string | null;
}): Promise<SaveResult> {
  await requireStudent();
  if (!isUuid(input.attemptId) || !isUuid(input.questionId)) {
    return { ok: false, error: "practice_bad_request" };
  }
  if (input.optionId != null && !isUuid(input.optionId)) {
    return { ok: false, error: "practice_bad_request" };
  }
  const text = typeof input.text === "string" ? input.text.slice(0, 5000) : null;

  const supabase = await createClient();
  const { error } = await supabase.rpc("practice_save_answer", {
    p_attempt_id: input.attemptId,
    p_question_id: input.questionId,
    p_option_id: input.optionId ?? null,
    p_text: text,
  });
  if (error) return { ok: false, error: practiceErrorCode(error) };
  return { ok: true };
}

/** Submits (or, after the deadline, closes) an attempt and shows the result. */
export async function submitPractice(attemptId: string): Promise<SaveResult> {
  await requireStudent();
  if (!isUuid(attemptId)) return { ok: false, error: "practice_bad_request" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("practice_submit_attempt", { p_attempt_id: attemptId });
  if (error) return { ok: false, error: practiceErrorCode(error) };
  return { ok: true };
}
