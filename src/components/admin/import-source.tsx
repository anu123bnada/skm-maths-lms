"use client";

export type ImportSourceCopy = {
  csv: string;
  csvHint: string;
  file: string;
  paste: string;
  mapTitle: string;
  mapHint: string;
  mapAuto: string;
  templateXlsx: string;
  templateCsv: string;
  fieldNames: Record<string, string>;
};

const control =
  "bg-background focus-visible:ring-ring mt-1.5 block min-h-11 w-full rounded-xl border px-3 text-base outline-none focus-visible:ring-2";

/**
 * The file / paste / column-mapping part shared by the marks and student import forms. Fields are
 * left uncontrolled: the form is submitted through a transition, so React does not reset them
 * between Preview and Save, and the uploaded file stays attached to the second submission.
 */
export function ImportSource({
  copy,
  templateBase,
  fields,
  headers,
  inputId,
}: {
  copy: ImportSourceCopy;
  templateBase: string;
  fields: readonly string[];
  headers: string[];
  inputId: string;
}) {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-semibold" htmlFor={`${inputId}-file`}>
          {copy.csv}
        </label>
        <p className="text-muted-foreground mt-1 text-xs">{copy.csvHint}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <input
            id={`${inputId}-file`}
            type="file"
            name="file"
            accept=".csv,.xlsx,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            aria-label={copy.file}
            className="block text-sm"
          />
          <a
            className="text-primary text-sm font-semibold underline"
            href={`${templateBase}?format=xlsx`}
          >
            {copy.templateXlsx}
          </a>
          <a
            className="text-primary text-sm font-semibold underline"
            href={`${templateBase}?format=csv`}
          >
            {copy.templateCsv}
          </a>
        </div>
        <label className="mt-3 block text-sm font-semibold" htmlFor={`${inputId}-paste`}>
          {copy.paste}
        </label>
        <textarea
          id={`${inputId}-paste`}
          name="csv"
          rows={6}
          spellCheck={false}
          className={`${control} font-mono text-sm`}
        />
      </div>

      {headers.length > 0 && (
        <fieldset className="rounded-xl border p-4">
          <legend className="px-1 text-sm font-bold">{copy.mapTitle}</legend>
          <p className="text-muted-foreground mb-3 text-xs">{copy.mapHint}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((field) => (
              <label key={field} className="block text-sm font-semibold">
                {copy.fieldNames[field] ?? field}
                <select name={`map_${field}`} defaultValue="" className={control}>
                  <option value="">{copy.mapAuto}</option>
                  {headers.map((h, i) => (
                    <option key={`${i}-${h}`} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
