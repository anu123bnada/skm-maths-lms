import { describe, expect, it } from "vitest";

import { practiceErrorCode } from "./errors";
import {
  averageAutoPct,
  formatClock,
  isTimeUp,
  percent,
  revisionPlan,
  secondsRemaining,
  stageOf,
  summariseAttempt,
  topicAccuracy,
  type AttemptTotals,
  type TopicProgress,
} from "./scoring";
import { parseMark, parsePaper, parseQuestion, parseStart, parseTopic } from "./validation";

const ID = "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b";
const ID2 = "7a1c9e3b-5d2f-4a8c-9e1b-3f5a7c9e1b2d";

const totals = (over: Partial<AttemptTotals> = {}): AttemptTotals => ({
  status: "graded",
  autoScore: 0,
  autoMax: 0,
  manualScore: 0,
  manualMax: 0,
  manualPending: 0,
  ...over,
});

describe("percent", () => {
  it("rounds to one decimal and refuses to divide by nothing", () => {
    expect(percent(2, 3)).toBe(66.7);
    expect(percent(0, 5)).toBe(0);
    expect(percent(5, 5)).toBe(100);
    expect(percent(1, 0)).toBeNull();
    expect(percent(Number.NaN, 4)).toBeNull();
  });
});

describe("summariseAttempt", () => {
  it("reports an MCQ-only attempt as final", () => {
    const s = summariseAttempt(totals({ autoScore: 7, autoMax: 10 }));
    expect(s).toMatchObject({ autoPct: 70, totalPct: 70, total: 7, totalMax: 10, isFinal: true });
    expect(s.awaitingMarking).toBe(0);
  });

  it("does not blend in written marks a teacher has not given yet", () => {
    const s = summariseAttempt(
      totals({
        status: "submitted",
        autoScore: 6,
        autoMax: 8,
        manualMax: 4,
        manualPending: 2,
      }),
    );
    expect(s.autoPct).toBe(75);
    expect(s.totalPct).toBeNull(); // not final
    expect(s.total).toBeNull();
    expect(s.manualPct).toBeNull();
    expect(s.awaitingMarking).toBe(2);
    expect(s.isFinal).toBe(false);
    expect(s.totalMax).toBe(12);
  });

  it("combines automatic and teacher marks once everything is marked", () => {
    const s = summariseAttempt(totals({ autoScore: 6, autoMax: 8, manualScore: 3, manualMax: 4 }));
    expect(s.total).toBe(9);
    expect(s.totalPct).toBe(75);
    expect(s.manualPct).toBe(75);
  });

  it("has no MCQ percentage for an all-written attempt", () => {
    const s = summariseAttempt(totals({ manualScore: 1, manualMax: 2 }));
    expect(s.autoPct).toBeNull();
    expect(s.totalPct).toBe(50);
  });

  it("never claims anything is awaiting marking for an open attempt", () => {
    expect(
      summariseAttempt(totals({ status: "in_progress", manualPending: 3 })).awaitingMarking,
    ).toBe(0);
  });
});

describe("time limit helpers", () => {
  const end = "2026-11-20T10:30:00.000Z";
  const at = (iso: string) => Date.parse(iso);

  it("counts whole seconds down and never goes negative", () => {
    expect(secondsRemaining(end, at("2026-11-20T10:29:00.000Z"))).toBe(60);
    expect(secondsRemaining(end, at("2026-11-20T10:29:59.200Z"))).toBe(1);
    expect(secondsRemaining(end, at("2026-11-20T10:31:00.000Z"))).toBe(0);
  });

  it("treats a missing or malformed deadline as untimed", () => {
    expect(secondsRemaining(null, 0)).toBeNull();
    expect(secondsRemaining("not a date", 0)).toBeNull();
    expect(isTimeUp(null, Number.MAX_SAFE_INTEGER)).toBe(false);
  });

  it("is time up exactly at the deadline", () => {
    expect(isTimeUp(end, at("2026-11-20T10:29:59.999Z"))).toBe(false);
    expect(isTimeUp(end, at("2026-11-20T10:30:00.000Z"))).toBe(true);
  });

  it("formats the clock", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(75)).toBe("1:15");
    expect(formatClock(3725)).toBe("1:02:05");
    expect(formatClock(-4)).toBe("0:00");
  });
});

describe("revision plan", () => {
  const topic = (
    id: string,
    questionCount: number,
    answered: number,
    correct: number,
  ): TopicProgress => ({
    topicId: id,
    questionCount,
    answered,
    correct,
  });

  it("classifies topics only on enough evidence", () => {
    expect(stageOf(0, null)).toBe("not_started");
    expect(stageOf(3, 100)).toBe("improving"); // 3 answers is too few to call it strong
    expect(stageOf(10, 85)).toBe("strong");
    expect(stageOf(10, 40)).toBe("needs_work");
    expect(stageOf(10, 65)).toBe("improving");
  });

  it("clamps accuracy so repeated answers cannot exceed 100%", () => {
    expect(topicAccuracy(4, 9)).toBe(100);
    expect(topicAccuracy(0, 0)).toBeNull();
  });

  it("puts the weakest topics first, then in-progress, then unstarted, then strong", () => {
    const plan = revisionPlan([
      topic("strong", 10, 10, 9),
      topic("fresh", 10, 0, 0),
      topic("weak", 10, 10, 3),
      topic("weaker", 10, 10, 1),
      topic("mid", 10, 10, 6),
      topic("empty", 0, 0, 0),
    ]);
    expect(plan.map((p) => p.topic.topicId)).toEqual(["weaker", "weak", "mid", "fresh", "strong"]);
    expect(plan[0]!.stage).toBe("needs_work");
    expect(plan[3]!.coverage).toBe(0);
    expect(plan[4]!.coverage).toBe(100);
  });

  it("averages only attempts that had MCQs", () => {
    expect(averageAutoPct([])).toBeNull();
    expect(averageAutoPct([{ autoScore: 0, autoMax: 0 }])).toBeNull();
    expect(
      averageAutoPct([
        { autoScore: 5, autoMax: 10 },
        { autoScore: 9, autoMax: 10 },
        { autoScore: 0, autoMax: 0 },
      ]),
    ).toBe(70);
  });
});

describe("practiceErrorCode", () => {
  it("finds the machine code inside a database message", () => {
    expect(practiceErrorCode({ message: "practice_time_up" })).toBe("practice_time_up");
    expect(practiceErrorCode({ message: "error: practice_attempt_open (P0001)" })).toBe(
      "practice_attempt_open",
    );
  });

  it("maps permission and foreign-key errors, and falls back to unknown", () => {
    expect(practiceErrorCode({ code: "42501", message: "denied" })).toBe("practice_no_access");
    expect(practiceErrorCode({ code: "23503", message: "fk" })).toBe("practice_bad_request");
    expect(practiceErrorCode({ message: "boom" })).toBe("unknown");
    expect(practiceErrorCode(null)).toBe("unknown");
  });
});

const goodQuestion = {
  grade_id: ID,
  topic_id: ID2,
  kind: "mcq",
  difficulty: "medium",
  marks: "2",
  body_en: "Solve x + 2 = 5.",
  option_A_en: "2",
  option_B_en: "3",
  option_C_en: "",
  correct: "B",
  explanation_en: "Subtract 2.",
  status: "draft",
};

describe("parseQuestion", () => {
  it("accepts a complete MCQ and keeps only filled options", () => {
    const result = parseQuestion(goodQuestion);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.options.map((o) => o.label)).toEqual(["A", "B"]);
    expect(result.data.key.correct_label).toBe("B");
    expect(result.data.question).toMatchObject({
      marks: 2,
      paper_id: null,
      paper_question_no: null,
    });
  });

  it("needs two options and a correct answer that exists", () => {
    const one = parseQuestion({ ...goodQuestion, option_B_en: "" });
    expect(one.ok).toBe(false);
    const missing = parseQuestion({ ...goodQuestion, correct: "D" });
    expect(!missing.ok && missing.errors.correct).toMatch(/one of the options/);
    const none = parseQuestion({ ...goodQuestion, correct: "" });
    expect(none.ok).toBe(false);
  });

  it("needs the question text in at least one language", () => {
    const result = parseQuestion({ ...goodQuestion, body_en: "", body_si: "" });
    expect(!result.ok && result.errors.body_en).toBeTruthy();
    expect(parseQuestion({ ...goodQuestion, body_en: "", body_si: "ප්‍රශ්නය" }).ok).toBe(true);
  });

  it("rejects bad marks", () => {
    for (const marks of ["", "0", "-1", "101", "abc", "1.234"]) {
      expect(parseQuestion({ ...goodQuestion, marks }).ok, marks).toBe(false);
    }
    expect(parseQuestion({ ...goodQuestion, marks: "0.5" }).ok).toBe(true);
  });

  it("ties a paper to its question number", () => {
    expect(parseQuestion({ ...goodQuestion, paper_id: ID }).ok).toBe(false);
    expect(parseQuestion({ ...goodQuestion, paper_question_no: "3" }).ok).toBe(false);
    const ok = parseQuestion({ ...goodQuestion, paper_id: ID, paper_question_no: "3" });
    expect(ok.ok && ok.data.question.paper_question_no).toBe(3);
  });

  it("ignores options for a written question and keeps its model answer", () => {
    const result = parseQuestion({
      ...goodQuestion,
      kind: "written",
      correct: "",
      option_A_en: "",
      option_B_en: "",
      model_answer_en: "x = 3",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.options).toEqual([]);
    expect(result.data.key).toMatchObject({ correct_label: null, model_answer_en: "x = 3" });
  });
});

describe("parseTopic and parsePaper", () => {
  it("requires both languages for a topic", () => {
    expect(parseTopic({ grade_id: ID, name_en: "Algebra", name_si: "", status: "draft" }).ok).toBe(
      false,
    );
    const ok = parseTopic({
      grade_id: ID,
      name_en: "Algebra",
      name_si: "වීජ ගණිතය",
      status: "published",
    });
    expect(ok.ok && ok.data.sort_order).toBe(0);
  });

  it("requires a year for a past paper but not for a teacher set", () => {
    const base = { grade_id: ID, title_en: "Paper", title_si: "Paper", status: "draft" };
    expect(parsePaper({ ...base, kind: "past_paper" }).ok).toBe(false);
    expect(parsePaper({ ...base, kind: "past_paper", exam_year: "2019" }).ok).toBe(true);
    expect(parsePaper({ ...base, kind: "teacher_set" }).ok).toBe(true);
    expect(parsePaper({ ...base, kind: "past_paper", exam_year: "1800" }).ok).toBe(false);
    expect(parsePaper({ ...base, kind: "teacher_set", duration_minutes: "0" }).ok).toBe(false);
  });
});

describe("parseMark", () => {
  it("accepts marks up to the question's maximum", () => {
    expect(parseMark({ answer_id: ID, marks: "3" }, 4).ok).toBe(true);
    expect(parseMark({ answer_id: ID, marks: "0" }, 4).ok).toBe(true);
    expect(parseMark({ answer_id: ID, marks: "4.5" }, 4).ok).toBe(false);
    expect(parseMark({ answer_id: ID, marks: "" }, 4).ok).toBe(false);
    expect(parseMark({ answer_id: ID, marks: "-1" }, 4).ok).toBe(false);
  });
});

describe("parseStart", () => {
  it("defaults to ten questions, untimed", () => {
    const r = parseStart({ scope: "topic", topic_id: ID });
    expect(r.ok && r.data).toMatchObject({
      count: 10,
      minutes: null,
      difficulty: null,
      paper_id: null,
    });
  });

  it("only allows the offered sizes and times", () => {
    expect(parseStart({ scope: "topic", topic_id: ID, count: "7" }).ok).toBe(false);
    expect(parseStart({ scope: "topic", topic_id: ID, minutes: "13" }).ok).toBe(false);
    expect(
      parseStart({ scope: "topic", topic_id: ID, count: "20", minutes: "30", difficulty: "hard" })
        .ok,
    ).toBe(true);
  });

  it("needs the id that matches the scope", () => {
    expect(parseStart({ scope: "paper", topic_id: ID }).ok).toBe(false);
    expect(parseStart({ scope: "paper", paper_id: ID }).ok).toBe(true);
    expect(parseStart({ scope: "topic" }).ok).toBe(false);
    expect(parseStart({ scope: "other", topic_id: ID }).ok).toBe(false);
  });
});
