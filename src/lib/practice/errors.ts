/**
 * The Practice Hub functions raise short machine codes (`practice_time_up`, ...). This maps
 * whatever Postgres / PostgREST returned to one of those codes so screens can translate it.
 */
export const PRACTICE_ERROR_CODES = [
  "practice_no_access",
  "practice_not_available",
  "practice_no_questions",
  "practice_attempt_open",
  "practice_attempt_closed",
  "practice_attempt_not_found",
  "practice_time_up",
  "practice_bad_request",
  "practice_question_not_in_attempt",
  "practice_question_not_ready",
  "practice_question_live",
  "practice_bad_marks",
  "practice_not_manual",
  "practice_answer_not_found",
] as const;

export type PracticeErrorCode = (typeof PRACTICE_ERROR_CODES)[number] | "unknown";

export function practiceErrorCode(
  error: { message?: string | null; code?: string | null } | null | undefined,
): PracticeErrorCode {
  const message = error?.message ?? "";
  for (const code of PRACTICE_ERROR_CODES) {
    if (message.includes(code)) return code;
  }
  if (error?.code === "42501") return "practice_no_access";
  // An option that does not belong to the question trips the composite foreign key.
  if (error?.code === "23503") return "practice_bad_request";
  return "unknown";
}

export function isPracticeErrorCode(value: unknown): value is PracticeErrorCode {
  return value === "unknown" || (PRACTICE_ERROR_CODES as readonly unknown[]).includes(value);
}
