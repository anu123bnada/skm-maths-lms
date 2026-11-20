"use server";

import { revalidatePath } from "next/cache";

import { isUuid } from "@/lib/admin/form";
import { requireStudent } from "@/lib/student/session";
import { createClient } from "@/lib/supabase/server";

export type ProgressResult = { ok: boolean; percent?: number; completed?: boolean };

/**
 * Records the signed-in student's progress through the database function, which runs as the
 * student: RLS only lets them write progress for a lesson they can access, and progress never
 * goes backwards. Used for "mark as complete" and for remembering the place in a lesson.
 */
export async function recordProgress(input: {
  lessonId: string;
  percent: number;
  positionSeconds?: number;
  complete?: boolean;
}): Promise<ProgressResult> {
  await requireStudent();
  if (!input || !isUuid(input.lessonId)) return { ok: false };

  const percent = Number.isFinite(input.percent) ? Math.round(input.percent) : 0;
  const position = Number.isFinite(input.positionSeconds)
    ? Math.round(input.positionSeconds ?? 0)
    : 0;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_lesson_progress", {
    p_lesson_id: input.lessonId,
    p_percent: percent,
    p_position_seconds: position,
    p_complete: input.complete === true,
  });
  if (error) {
    // 42501 / RLS: no access to this lesson. Anything else is logged.
    if (error.code !== "42501") console.error("[content] could not record progress", error);
    return { ok: false };
  }
  revalidatePath("/student", "layout");
  const row = data as { progress_percent: number; completed_at: string | null } | null;
  return { ok: true, percent: row?.progress_percent, completed: row?.completed_at != null };
}
