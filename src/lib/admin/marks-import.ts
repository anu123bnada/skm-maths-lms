import { ASSESSMENT_TYPES, examKindFor, type AssessmentType } from "./paper-marks";
import { reader, type Parsed } from "./form";

type Raw = Record<string, string | undefined>;

export type ImportHeader = {
  class_id: string;
  title: string;
  exam_date: string;
  assessment_type: AssessmentType;
  exam_kind: "monthly_paper" | "term_test";
  topic: string | null;
  max_marks: number;
  pass_marks: number | null;
};

/** The paper details that go with an imported mark sheet. Same rules as the manual entry form. */
export function parseImportHeader(values: Raw): Parsed<ImportHeader> {
  const r = reader(values);
  const class_id = r.uuid("class_id", { required: true });
  const title = r.text("title", { required: true, max: 120 });
  const exam_date = r.date("exam_date", { required: true });
  const assessment_type = r.oneOf("assessment_type", ASSESSMENT_TYPES, { required: true });
  const topic = r.text("topic", { max: 200 });
  const max_marks = r.money("max_marks", { required: true });
  if (max_marks !== null && (max_marks <= 0 || max_marks > 9999)) {
    r.fail("max_marks", "Enter a maximum between 1 and 9999.");
  }
  const pass_marks = r.money("pass_marks");
  if (pass_marks !== null && max_marks !== null && pass_marks > max_marks) {
    r.fail("pass_marks", `Cannot be more than ${max_marks}.`);
  }
  return r.done({
    class_id: class_id as string,
    title: title as string,
    exam_date: exam_date as string,
    assessment_type: assessment_type as AssessmentType,
    exam_kind: examKindFor((assessment_type ?? "custom") as AssessmentType),
    topic,
    max_marks: max_marks as number,
    pass_marks,
  });
}
