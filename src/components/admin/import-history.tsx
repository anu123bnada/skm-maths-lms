import { EmptyNote, Panel } from "@/components/admin/ui";
import { getLocale } from "@/i18n/server";
import { adminTr } from "@/lib/admin/tr";
import { createClient } from "@/lib/supabase/server";

type Batch = {
  id: string;
  source_format: string;
  file_name: string | null;
  rows_read: number;
  rows_applied: number;
  created_at: string;
  profiles: { full_name: string } | { full_name: string }[] | null;
};

/** The last imports of one kind: who, when, which file, how many rows. No file contents. */
export async function ImportHistory({ kind }: { kind: "marks" | "students" }) {
  const [tr, locale] = await Promise.all([adminTr(), getLocale()]);
  const db = await createClient();
  const { data, error } = await db
    .from("import_batches")
    .select(
      "id, source_format, file_name, rows_read, rows_applied, created_at, profiles(full_name)",
    )
    .eq("kind", kind)
    .order("created_at", { ascending: false })
    .limit(10);
  const format = new Intl.DateTimeFormat(locale === "si" ? "si-LK" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Colombo",
  });
  const rows = (data ?? []) as unknown as Batch[];
  return (
    <Panel title={tr("Import history")}>
      {error ? (
        <EmptyNote>The import history could not be loaded.</EmptyNote>
      ) : rows.length === 0 ? (
        <EmptyNote>No imports yet.</EmptyNote>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-muted-foreground border-b text-xs">
                <th className="py-1.5 pr-3">{tr("When")}</th>
                <th className="py-1.5 pr-3">{tr("File")}</th>
                <th className="py-1.5 pr-3">{tr("Rows applied")}</th>
                <th className="py-1.5">{tr("By")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => {
                const who = Array.isArray(b.profiles) ? b.profiles[0] : b.profiles;
                return (
                  <tr key={b.id} className="border-b last:border-0">
                    <td className="py-1.5 pr-3 whitespace-nowrap">
                      {format.format(new Date(b.created_at))}
                    </td>
                    <td className="py-1.5 pr-3">
                      {b.file_name ?? tr("Pasted text")} · {b.source_format.toUpperCase()}
                    </td>
                    <td className="tabular py-1.5 pr-3">
                      {b.rows_applied} / {b.rows_read}
                    </td>
                    <td className="py-1.5">{who?.full_name ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
