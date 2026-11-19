import { ActionForm, Field, Select, SubmitButton, TextArea } from "@/components/admin/form";
import { Pair } from "@/components/admin/ui";
import type { GradeOption, PaperRow, QuestionDetail, TopicRow } from "@/lib/practice/admin";
import { OPTION_LABELS } from "@/lib/practice/validation";

import { saveQuestion } from "@/app/admin/practice/actions";

type Props = {
  grades: GradeOption[];
  topics: TopicRow[];
  papers: PaperRow[];
  question?: QuestionDetail | null;
  /** Pre-filled choices for a new question. */
  defaults?: { gradeId?: string; topicId?: string; paperId?: string };
};

/** One form for the question, its options, its key and its status. Shared by "new" and "edit". */
export function QuestionForm({ grades, topics, papers, question, defaults = {} }: Props) {
  const q = question ?? null;
  const optionOf = (label: string) => q?.options.find((o) => o.label === label);

  return (
    <ActionForm action={saveQuestion}>
      {q && <input type="hidden" name="id" value={q.id} />}

      <Pair>
        <Select
          name="grade_id"
          label="Grade"
          required
          defaultValue={q?.gradeId ?? defaults.gradeId}
          options={grades.map((g) => ({ value: g.id, label: `Grade ${g.level}` }))}
          placeholder="Choose a grade"
        />
        <Select
          name="topic_id"
          label="Topic"
          required
          defaultValue={q?.topicId ?? defaults.topicId}
          hint="Must belong to the grade above."
          options={topics.map((t) => ({
            value: t.id,
            label: `Grade ${t.gradeLevel} · ${t.nameEn}`,
          }))}
          placeholder="Choose a topic"
        />
      </Pair>

      <div className="grid gap-5 sm:grid-cols-3">
        <Select
          name="kind"
          label="Type"
          required
          defaultValue={q?.kind ?? "mcq"}
          hint="Multiple choice is marked automatically. Written answers are marked by a teacher."
          options={[
            { value: "mcq", label: "Multiple choice (automatic)" },
            { value: "written", label: "Written (teacher marks)" },
          ]}
        />
        <Select
          name="difficulty"
          label="Difficulty"
          required
          defaultValue={q?.difficulty ?? "medium"}
          options={[
            { value: "easy", label: "Easy" },
            { value: "medium", label: "Medium" },
            { value: "hard", label: "Hard" },
          ]}
        />
        <Field
          name="marks"
          label="Marks"
          required
          inputMode="decimal"
          defaultValue={q ? String(q.marks) : "1"}
        />
      </div>

      <Pair>
        <Select
          name="paper_id"
          label="Paper (optional)"
          defaultValue={q?.paperId ?? defaults.paperId ?? ""}
          placeholder="Not part of a paper"
          options={papers.map((p) => ({
            value: p.id,
            label: `Grade ${p.gradeLevel} · ${p.titleEn}${p.examYear ? ` (${p.examYear})` : ""}`,
          }))}
        />
        <Field
          name="paper_question_no"
          label="Number in the paper"
          type="number"
          inputMode="numeric"
          defaultValue={q?.paperNo ? String(q.paperNo) : ""}
          hint="Papers show questions in this order."
        />
      </Pair>

      <Pair>
        <TextArea
          name="body_en"
          label="Question (English)"
          rows={5}
          maxLength={4000}
          defaultValue={q?.bodyEn ?? ""}
        />
        <TextArea
          name="body_si"
          label="Question (Sinhala)"
          lang="si"
          rows={5}
          maxLength={4000}
          defaultValue={q?.bodySi ?? ""}
        />
      </Pair>
      <p className="text-muted-foreground -mt-2 text-xs">
        Plain text. Write at least one language. Mathematics is shown as typed (for example x^2 + 3x
        - 4 = 0), so use the form you want students to read.
      </p>

      <fieldset className="space-y-4 rounded-xl border p-4">
        <legend className="px-2 text-sm font-semibold">Options (multiple choice only)</legend>
        <p className="text-muted-foreground text-xs">
          Fill in at least two. A row left empty is not shown to students. Ignored for written
          questions.
        </p>
        {OPTION_LABELS.map((label) => (
          <div key={label}>
            <p className="mb-1 text-sm font-semibold">Option {label}</p>
            <Pair>
              <Field
                name={`option_${label}_en`}
                label="English"
                maxLength={1000}
                defaultValue={optionOf(label)?.en ?? ""}
              />
              <Field
                name={`option_${label}_si`}
                label="Sinhala"
                lang="si"
                maxLength={1000}
                defaultValue={optionOf(label)?.si ?? ""}
              />
            </Pair>
          </div>
        ))}
        <Select
          name="correct"
          label="Correct option"
          defaultValue={q?.correctLabel ?? ""}
          placeholder="Choose the correct option"
          options={OPTION_LABELS.map((l) => ({ value: l, label: `Option ${l}` }))}
          hint="Students never receive this until they have finished the quiz."
        />
      </fieldset>

      <Pair>
        <TextArea
          name="explanation_en"
          label="Explanation (English)"
          rows={3}
          maxLength={4000}
          defaultValue={q?.explanationEn ?? ""}
        />
        <TextArea
          name="explanation_si"
          label="Explanation (Sinhala)"
          lang="si"
          rows={3}
          maxLength={4000}
          defaultValue={q?.explanationSi ?? ""}
        />
      </Pair>
      <Pair>
        <TextArea
          name="model_answer_en"
          label="Model answer (English, written questions)"
          rows={3}
          maxLength={4000}
          defaultValue={q?.modelAnswerEn ?? ""}
          hint="Shown to the student and to the marker. Not used to mark anything."
        />
        <TextArea
          name="model_answer_si"
          label="Model answer (Sinhala, written questions)"
          lang="si"
          rows={3}
          maxLength={4000}
          defaultValue={q?.modelAnswerSi ?? ""}
        />
      </Pair>

      <Field
        name="source_note"
        label="Source note (optional)"
        maxLength={300}
        defaultValue={q?.sourceNote ?? ""}
        hint="For your own records, e.g. who wrote it. Do not paste questions you do not have the right to reuse."
      />

      <Select
        name="status"
        label="Status"
        required
        defaultValue={q?.status ?? "draft"}
        className="max-w-xs"
        hint="Students see a question only when it is published. A published multiple-choice question must keep two options and a correct answer."
        options={[
          { value: "draft", label: "Draft" },
          { value: "published", label: "Published" },
          { value: "archived", label: "Archived" },
        ]}
      />

      <SubmitButton>{q ? "Save question" : "Create question"}</SubmitButton>
    </ActionForm>
  );
}
