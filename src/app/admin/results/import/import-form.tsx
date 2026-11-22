"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { SAMPLE_CSV } from "@/lib/admin/marks-csv";

import { runMarksImport, type ImportState } from "./actions";

type Option = { value: string; label: string };
type Copy = Record<
  | "class"
  | "choose"
  | "title"
  | "date"
  | "type"
  | "topic"
  | "max"
  | "pass"
  | "csv"
  | "csvHint"
  | "file"
  | "preview"
  | "save"
  | "ready"
  | "notReady"
  | "rows"
  | "line"
  | "admission"
  | "student"
  | "status"
  | "marks"
  | "problems"
  | "missing"
  | "saved"
  | "draftNote"
  | "graded"
  | "absent"
  | "not_submitted"
  | "saveFailed"
  | "fixFields"
  | "denied",
  string
>;

const control =
  "bg-background focus-visible:ring-ring mt-1.5 block min-h-11 w-full rounded-xl border px-3 text-base outline-none focus-visible:ring-2";

export function ImportForm({
  classes,
  types,
  copy,
  initialClass,
}: {
  classes: Option[];
  types: Option[];
  copy: Copy;
  initialClass: string;
}) {
  const [state, action, pending] = useActionState<ImportState, FormData>(runMarksImport, {
    status: "idle",
  });
  const [f, setF] = useState({
    class_id: initialClass,
    title: "",
    exam_date: "",
    assessment_type: "weekly",
    topic: "",
    max_marks: "100",
    pass_marks: "",
    csv: "",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((prev) => ({ ...prev, [k]: e.target.value }));
  const errors = state.status === "error" ? (state.errors ?? {}) : {};
  const err = (k: string) =>
    errors[k] ? <span className="text-destructive mt-1 block text-xs">{errors[k]}</span> : null;

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setF((prev) => ({ ...prev, csv: text }));
  };

  // Submitting through a transition (instead of <form action>) stops React from resetting the
  // fields after each step, so the choices stay visible between Preview and Save.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const data = new FormData(event.currentTarget);
    if (submitter?.name) data.set(submitter.name, submitter.value);
    startTransition(() => action(data));
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          {copy.class}
          <input type="hidden" name="class_id" value={f.class_id} />
          <select
            key={`${state.status}-${f.class_id}`}
            value={f.class_id}
            onChange={set("class_id")}
            className={control}
          >
            <option value="">{copy.choose}</option>
            {classes.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          {err("class_id")}
        </label>
        <label className="block text-sm font-semibold">
          {copy.type}
          <input type="hidden" name="assessment_type" value={f.assessment_type} />
          <select
            key={`${state.status}-${f.assessment_type}`}
            value={f.assessment_type}
            onChange={set("assessment_type")}
            className={control}
          >
            {types.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          {err("assessment_type")}
        </label>
        <label className="block text-sm font-semibold">
          {copy.title}
          <input
            name="title"
            value={f.title}
            onChange={set("title")}
            maxLength={120}
            className={control}
            required
          />
          {err("title")}
        </label>
        <label className="block text-sm font-semibold">
          {copy.date}
          <input
            name="exam_date"
            type="date"
            value={f.exam_date}
            onChange={set("exam_date")}
            className={control}
            required
          />
          {err("exam_date")}
        </label>
        <label className="block text-sm font-semibold">
          {copy.max}
          <input
            name="max_marks"
            inputMode="decimal"
            value={f.max_marks}
            onChange={set("max_marks")}
            className={control}
            required
          />
          {err("max_marks")}
        </label>
        <label className="block text-sm font-semibold">
          {copy.pass}
          <input
            name="pass_marks"
            inputMode="decimal"
            value={f.pass_marks}
            onChange={set("pass_marks")}
            className={control}
          />
          {err("pass_marks")}
        </label>
        <label className="block text-sm font-semibold sm:col-span-2">
          {copy.topic}
          <input
            name="topic"
            value={f.topic}
            onChange={set("topic")}
            maxLength={200}
            className={control}
          />
        </label>
      </div>

      <div>
        <label className="block text-sm font-semibold" htmlFor="csv-text">
          {copy.csv}
        </label>
        <p className="text-muted-foreground mt-1 text-xs">{copy.csvHint}</p>
        <input
          type="file"
          accept=".csv,text/csv,text/plain"
          aria-label={copy.file}
          onChange={(e) => void loadFile(e.target.files?.[0])}
          className="mt-2 block text-sm"
        />
        <textarea
          id="csv-text"
          name="csv"
          value={f.csv}
          onChange={set("csv")}
          rows={8}
          spellCheck={false}
          className={`${control} font-mono text-sm`}
          placeholder={SAMPLE_CSV}
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" name="intent" value="preview" variant="outline" disabled={pending}>
          {copy.preview}
        </Button>
        <Button
          type="submit"
          name="intent"
          value="save"
          disabled={pending || state.status !== "preview" || !state.readyToSave}
        >
          {copy.save}
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">{copy.draftNote}</p>

      {state.status === "error" && (
        <p
          role="alert"
          className="bg-destructive/10 text-destructive rounded-xl px-4 py-3 text-sm font-medium"
        >
          {copy[state.code]}
        </p>
      )}
      {state.status === "saved" && (
        <p
          role="status"
          className="bg-success/10 text-success rounded-xl px-4 py-3 text-sm font-medium"
        >
          {copy.saved.replace("{n}", String(state.saved))}
        </p>
      )}
      {state.status === "preview" && (
        <section aria-label={copy.preview} className="space-y-3">
          <p
            role="status"
            className={`rounded-xl px-4 py-3 text-sm font-medium ${state.readyToSave ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}
          >
            {state.readyToSave ? copy.ready : copy.notReady} ·{" "}
            {copy.rows.replace("{n}", String(state.plan.rowsRead))}
          </p>
          {state.plan.problems.length > 0 && (
            <div>
              <h3 className="text-sm font-bold">{copy.problems}</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                {state.plan.problems.slice(0, 50).map((p, i) => (
                  <li key={i}>
                    {p.line > 0 ? `${copy.line} ${p.line}: ` : ""}
                    {p.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {state.plan.entries.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-muted-foreground border-b text-xs">
                    <th className="py-1.5 pr-3">{copy.line}</th>
                    <th className="py-1.5 pr-3">{copy.admission}</th>
                    <th className="py-1.5 pr-3">{copy.student}</th>
                    <th className="py-1.5 pr-3">{copy.status}</th>
                    <th className="py-1.5">{copy.marks}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.plan.entries.map((e) => (
                    <tr key={e.studentId} className="border-b last:border-0">
                      <td className="tabular py-1.5 pr-3">{e.line}</td>
                      <td className="py-1.5 pr-3">{e.admissionNo}</td>
                      <td className="py-1.5 pr-3">{e.name}</td>
                      <td className="py-1.5 pr-3">{copy[e.status]}</td>
                      <td className="tabular py-1.5">{e.marks ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {state.plan.missingFromFile.length > 0 && (
            <p className="text-muted-foreground text-xs">
              {copy.missing}: {state.plan.missingFromFile.join(", ")}
            </p>
          )}
        </section>
      )}
    </form>
  );
}
