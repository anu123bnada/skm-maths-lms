import { reader, type RawValues } from "@/lib/admin/form";

import { QUIZ_MINUTES, QUIZ_SIZES } from "./scoring";

/**
 * Parsers for the Practice Hub forms. Limits mirror the CHECK constraints in
 * 20261118120500_a07_practice_hub.sql, so most bad input is caught here with a clear message.
 */

export const STATUSES = ["draft", "published", "archived"] as const;
export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export const QUESTION_KINDS = ["mcq", "written"] as const;
export const PAPER_KINDS = ["past_paper", "model_paper", "teacher_set"] as const;
/** Option labels the editor offers. */
export const OPTION_LABELS = ["A", "B", "C", "D", "E"] as const;

export type Status = (typeof STATUSES)[number];
export type Difficulty = (typeof DIFFICULTIES)[number];
export type QuestionKind = (typeof QUESTION_KINDS)[number];
export type PaperKind = (typeof PAPER_KINDS)[number];

export function parseTopic(values: RawValues) {
  const r = reader(values);
  return r.done({
    grade_id: r.uuid("grade_id", { required: true }),
    name_en: r.text("name_en", { required: true, max: 120 }),
    name_si: r.text("name_si", { required: true, max: 120 }),
    sort_order: r.int("sort_order", { min: 0, max: 9999 }) ?? 0,
    status: r.oneOf("status", STATUSES, { required: true }),
  });
}

export function parsePaper(values: RawValues) {
  const r = reader(values);
  const kind = r.oneOf("kind", PAPER_KINDS, { required: true });
  const year = r.int("exam_year", { min: 1990, max: 2100 });
  if (kind === "past_paper" && year === null && !r.errors.exam_year) {
    r.fail("exam_year", "A past paper needs the year it was sat.");
  }
  return r.done({
    grade_id: r.uuid("grade_id", { required: true }),
    kind,
    exam_year: year,
    title_en: r.text("title_en", { required: true, max: 160 }),
    title_si: r.text("title_si", { required: true, max: 160 }),
    source_note: r.text("source_note", { max: 300 }),
    duration_minutes: r.int("duration_minutes", { min: 1, max: 300 }),
    status: r.oneOf("status", STATUSES, { required: true }),
  });
}

export type ParsedOption = {
  label: string;
  body_en: string | null;
  body_si: string | null;
  sort_order: number;
};

/** "2", "1.5", "0.5". Marks run from a quarter to 100. */
function marks(r: ReturnType<typeof reader>, name: string): number | null {
  const raw = r.raw(name);
  if (!raw) {
    r.fail(name, "Required.");
    return null;
  }
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(raw)) {
    r.fail(name, "Enter marks such as 1, 2 or 2.5.");
    return null;
  }
  const value = Number(raw);
  if (value <= 0 || value > 100) {
    r.fail(name, "Marks must be above 0 and at most 100.");
    return null;
  }
  return value;
}

export function parseQuestion(values: RawValues) {
  const r = reader(values);
  const kind = r.oneOf("kind", QUESTION_KINDS, { required: true });
  const bodyEn = r.text("body_en", { max: 4000 });
  const bodySi = r.text("body_si", { max: 4000 });
  if (!bodyEn && !bodySi && !r.errors.body_en) {
    r.fail("body_en", "Write the question in at least one language.");
  }

  const paperId = r.uuid("paper_id");
  const paperNo = r.int("paper_question_no", { min: 1, max: 500 });
  if (paperId && paperNo === null && !r.errors.paper_question_no) {
    r.fail("paper_question_no", "Give the question's number in the paper.");
  }
  if (!paperId && paperNo !== null) {
    r.fail("paper_id", "Choose the paper this number belongs to, or clear the number.");
  }

  const options: ParsedOption[] = [];
  let correct: string | null = null;
  if (kind === "mcq") {
    for (const label of OPTION_LABELS) {
      const en = r.text(`option_${label}_en`, { max: 1000 });
      const si = r.text(`option_${label}_si`, { max: 1000 });
      if (en || si) {
        options.push({ label, body_en: en, body_si: si, sort_order: options.length });
      }
    }
    if (options.length < 2)
      r.fail("option_A_en", "A multiple-choice question needs at least two options.");
    correct = r.oneOf("correct", OPTION_LABELS, { required: true });
    if (correct && !options.some((o) => o.label === correct) && !r.errors.correct) {
      r.fail("correct", "The correct answer must be one of the options you filled in.");
    }
  }

  return r.done({
    question: {
      grade_id: r.uuid("grade_id", { required: true }),
      topic_id: r.uuid("topic_id", { required: true }),
      paper_id: paperId,
      paper_question_no: paperId ? paperNo : null,
      kind,
      difficulty: r.oneOf("difficulty", DIFFICULTIES, { required: true }),
      body_en: bodyEn,
      body_si: bodySi,
      marks: marks(r, "marks"),
      source_note: r.text("source_note", { max: 300 }),
    },
    options,
    key: {
      correct_label: correct,
      explanation_en: r.text("explanation_en", { max: 4000 }),
      explanation_si: r.text("explanation_si", { max: 4000 }),
      model_answer_en: kind === "written" ? r.text("model_answer_en", { max: 4000 }) : null,
      model_answer_si: kind === "written" ? r.text("model_answer_si", { max: 4000 }) : null,
    },
    status: r.oneOf("status", STATUSES, { required: true }),
  });
}

/** A teacher's marks for one written answer. */
export function parseMark(values: RawValues, max: number) {
  const r = reader(values);
  const raw = r.raw("marks");
  let value: number | null = null;
  if (!raw) {
    r.fail("marks", "Enter the marks awarded (0 if none).");
  } else if (!/^\d{1,3}(\.\d{1,2})?$/.test(raw)) {
    r.fail("marks", "Enter marks such as 0, 1 or 2.5.");
  } else {
    value = Number(raw);
    if (value > max) r.fail("marks", `At most ${max}.`);
  }
  return r.done({ answer_id: r.uuid("answer_id", { required: true }), marks: value });
}

/** What a student asks for when starting a quiz. Untimed is the default. */
export function parseStart(values: RawValues) {
  const r = reader(values);
  const scope = r.oneOf("scope", ["topic", "paper"] as const, { required: true });
  const count = r.int("count", { min: 1, max: 40 });
  const minutes = r.int("minutes", { min: 1, max: 300 });
  if (count !== null && !(QUIZ_SIZES as readonly number[]).includes(count)) {
    r.fail("count", "Choose one of the listed sizes.");
  }
  if (minutes !== null && !(QUIZ_MINUTES as readonly number[]).includes(minutes)) {
    r.fail("minutes", "Choose one of the listed times.");
  }
  return r.done({
    scope,
    topic_id: scope === "topic" ? r.uuid("topic_id", { required: true }) : null,
    paper_id: scope === "paper" ? r.uuid("paper_id", { required: true }) : null,
    count: count ?? 10,
    difficulty: r.oneOf("difficulty", DIFFICULTIES),
    minutes,
  });
}
