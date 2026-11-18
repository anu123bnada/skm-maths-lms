import { NextResponse, type NextRequest } from "next/server";

import { isUuid } from "@/lib/admin/form";
import { getSessionProfile } from "@/lib/auth/session";
import {
  downloadName,
  LESSON_BUCKET,
  pathBelongsToLesson,
  SIGNED_URL_SECONDS,
} from "@/lib/content/files";
import { createClient } from "@/lib/supabase/server";

/**
 * The only way a lesson file leaves private storage.
 *
 *  1. Signed-in user (the proxy already sends visitors to /login).
 *  2. The resource is read with the user's own session. RLS (`can_access_lesson`) returns the
 *     row only for staff, or a student who is enrolled, active, unexpired and has a paid or
 *     waived invoice for the lesson's month (or the lesson is a published free preview).
 *  3. The signed link is created with the same session, so the storage policy checks access a
 *     second time. The link lasts one minute and is used at once (redirect), never stored or
 *     shown on a page.
 *
 * Every refusal is the same 404, so the route does not reveal which files exist.
 * `?download=1` makes the browser save the file instead of showing it.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ lessonId: string; resourceId: string }> },
) {
  const { lessonId, resourceId } = await params;
  const notFound = () =>
    new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

  if (!isUuid(lessonId) || !isUuid(resourceId)) return notFound();

  const profile = await getSessionProfile();
  if (!profile) {
    return new NextResponse("Sign in required", {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const supabase = await createClient();
  const { data: resource, error } = await supabase
    .from("lesson_resources")
    .select("title, storage_path")
    .eq("id", resourceId)
    .eq("lesson_id", lessonId)
    .maybeSingle();
  if (error) console.error("[content] file lookup failed", error);

  const path = resource?.storage_path;
  if (!resource || !path || !pathBelongsToLesson(path, lessonId)) return notFound();

  const download = request.nextUrl.searchParams.get("download") === "1";
  const signed = await supabase.storage
    .from(LESSON_BUCKET)
    .createSignedUrl(
      path,
      SIGNED_URL_SECONDS,
      download ? { download: downloadName(resource.title, path) } : undefined,
    );
  if (signed.error || !signed.data?.signedUrl) {
    console.error("[content] could not sign file", signed.error);
    return notFound();
  }

  return NextResponse.redirect(signed.data.signedUrl, {
    status: 302,
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}
