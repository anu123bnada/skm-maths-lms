import "server-only";

import { applyMapping, ingestPaste, ingestUpload, INGEST_MESSAGE, tableToCsv } from "./ingest";

export type FormSource =
  | {
      ok: true;
      source: "csv" | "xlsx" | "paste";
      fileName: string | null;
      /** The file's own header row, for the column-mapping choices. */
      headers: string[];
      /** The table after the chosen column mapping, as CSV text for the shared validators. */
      csv: string;
    }
  | { ok: false; message: string };

/**
 * Reads the uploaded file (preferred) or the pasted text of an import form on the server, then
 * applies the optional column mapping (`map_<field>` form values naming a header of the file).
 * `translate` turns the English reason into the staff member's language.
 */
export async function sourceFromForm(
  formData: FormData,
  fields: readonly string[],
  translate: (message: string) => string,
): Promise<FormSource> {
  const file = formData.get("file");
  let ingested;
  if (file instanceof File && file.size > 0) {
    if (file.size > 2_000_000) return { ok: false, message: translate(INGEST_MESSAGE.too_large) };
    ingested = ingestUpload({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
  } else {
    const pasted = formData.get("csv");
    ingested = ingestPaste(typeof pasted === "string" ? pasted.slice(0, 200_000) : "");
  }
  if (!ingested.ok) return { ok: false, message: translate(INGEST_MESSAGE[ingested.error]) };

  const mapping: Record<string, string | undefined> = {};
  for (const field of fields) {
    const chosen = formData.get(`map_${field}`);
    if (typeof chosen === "string" && chosen !== "") mapping[field] = chosen;
  }
  const table = applyMapping(ingested.table, mapping);
  return {
    ok: true,
    source: ingested.source,
    fileName: ingested.fileName,
    headers: ingested.table[0] ?? [],
    csv: tableToCsv(table),
  };
}
