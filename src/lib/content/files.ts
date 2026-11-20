/** Rules for lesson files uploaded to the private `lesson-files` bucket. Pure. */

export const LESSON_BUCKET = "lesson-files";
export const MAX_FILE_BYTES = 50 * 1024 * 1024; // matches the bucket's file_size_limit
/** Signed links are used the moment they are created; this is only the safety margin. */
export const SIGNED_URL_SECONDS = 60;

const TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export type FileCheck = { ok: true; extension: string } | { ok: false; error: string };

export function checkLessonFile(file: { type: string; size: number }): FileCheck {
  const extension = TYPES[file.type];
  if (!extension) return { ok: false, error: "Upload a PDF, or a JPG, PNG or WebP image." };
  if (file.size <= 0) return { ok: false, error: "The file is empty." };
  if (file.size > MAX_FILE_BYTES) return { ok: false, error: "The file is larger than 50 MB." };
  return { ok: true, extension };
}

/** `<lesson_id>/<random>.<ext>`: the folder is what the storage policy checks. */
export function lessonFilePath(lessonId: string, id: string, extension: string): string {
  return `${lessonId}/${id}.${extension}`;
}

export function pathBelongsToLesson(path: string, lessonId: string): boolean {
  return path.startsWith(`${lessonId}/`) && !path.split("/").includes("..");
}

/** A safe file name for the Content-Disposition of a download. */
export function downloadName(title: string, storagePath: string): string {
  const extension = storagePath.split(".").pop() ?? "pdf";
  const base =
    title
      .normalize("NFKC")
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80) || "lesson-file";
  return `${base}.${extension}`;
}

export const PDF_MAGIC = "%PDF-";

/** Do these leading bytes begin a PDF? */
export function startsWithPdfMagic(bytes: Uint8Array | undefined): boolean {
  if (!bytes || bytes.length < PDF_MAGIC.length) return false;
  return PDF_MAGIC.split("").every((c, i) => bytes[i] === c.charCodeAt(0));
}
