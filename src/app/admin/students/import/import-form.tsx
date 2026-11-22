"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { SAMPLE_STUDENTS_CSV } from "@/lib/admin/students-csv";

import { runStudentImport, type StudentImportState } from "./actions";

type Option = { value: string; label: string };
type Copy = Record<
  | "year"
  | "choose"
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
  | "grade"
  | "guardian"
  | "problems"
  | "saved"
  | "partial"
  | "note"
  | "saveFailed"
  | "fixFields"
  | "denied",
  string
>;

const control =
  "bg-background focus-visible:ring-ring mt-1.5 block min-h-11 w-full rounded-xl border px-3 text-base outline-none focus-visible:ring-2";

export function StudentImportForm({
  years,
  grades,
  copy,
}: {
  years: Option[];
  grades: Option[];
  copy: Copy;
}) {
  const [state, action, pending] = useActionState<StudentImportState, FormData>(runStudentImport, {
    status: "idle",
  });
  const [year, setYear] = useState(years.find((y) => y.label.includes("(current)"))?.value ?? "");
  const [csv, setCsv] = useState("");
  const gradeLabel = (id: string) => grades.find((g) => g.value === id)?.label ?? "";

  const loadFile = async (file: File | undefined) => {
    if (file) setCsv(await file.text());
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
      <label className="block text-sm font-semibold sm:max-w-xs">
        {copy.year}
        {/* React resets a form's fields after an action; a hidden copy keeps the choice for the next step. */}
        <input type="hidden" name="academic_year_id" value={year} />
        <select
          key={`${state.status}-${year}`}
          value={year}
          onChange={(e) => setYear(e.target.value)}
          className={control}
        >
          <option value="">{copy.choose}</option>
          {years.map((y) => (
            <option key={y.value} value={y.value}>
              {y.label}
            </option>
          ))}
        </select>
      </label>

      <div>
        <label className="block text-sm font-semibold" htmlFor="students-csv">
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
          id="students-csv"
          name="csv"
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          rows={8}
          spellCheck={false}
          className={`${control} font-mono text-sm`}
          placeholder={SAMPLE_STUDENTS_CSV}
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
      <p className="text-muted-foreground text-xs">{copy.note}</p>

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
          {copy.saved.replace("{n}", String(state.created))}
        </p>
      )}
      {state.status === "partial" && (
        <p
          role="alert"
          className="bg-destructive/10 text-destructive rounded-xl px-4 py-3 text-sm font-medium"
        >
          {copy.partial
            .replace("{n}", String(state.created))
            .replace("{line}", String(state.failedLine))}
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
          {state.plan.rows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-muted-foreground border-b text-xs">
                    <th className="py-1.5 pr-3">{copy.line}</th>
                    <th className="py-1.5 pr-3">{copy.admission}</th>
                    <th className="py-1.5 pr-3">{copy.student}</th>
                    <th className="py-1.5 pr-3">{copy.grade}</th>
                    <th className="py-1.5">{copy.guardian}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.plan.rows.map((r) => (
                    <tr key={r.line} className="border-b last:border-0">
                      <td className="tabular py-1.5 pr-3">{r.line}</td>
                      <td className="py-1.5 pr-3">{r.admission_no ?? "—"}</td>
                      <td className="py-1.5 pr-3">{r.full_name}</td>
                      <td className="py-1.5 pr-3">{gradeLabel(r.grade_id)}</td>
                      <td className="py-1.5">
                        {r.guardian_name} · {r.guardian_phone}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </form>
  );
}
