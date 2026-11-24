import { hasRole } from "@/lib/auth/roles";
import { getSessionProfile } from "@/lib/auth/session";
import { templateBytes } from "@/lib/spreadsheet/ingest";

export const dynamic = "force-dynamic";

/** Downloadable template (xlsx or csv). Staff only; the content is static example data. */
export async function GET(request: Request) {
  const profile = await getSessionProfile();
  if (!profile || !hasRole(profile.role, "staff")) {
    return new Response("Not found", { status: 404 });
  }
  const format = new URL(request.url).searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const file = templateBytes("students", format);
  return new Response(file.body as BodyInit, {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="${file.fileName}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
