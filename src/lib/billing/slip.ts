/**
 * Payment slip files: what is accepted, and how it is named. Pure, so it is unit
 * tested. The type is decided from the file's own bytes, never from the browser's
 * claimed content type or the file name, so a renamed script cannot be uploaded.
 * Limits mirror the `payment-slips` bucket (5 MB; JPEG, PNG, WebP, PDF).
 */

export const SLIP_MAX_BYTES = 5 * 1024 * 1024;

export type SlipKind = { ext: "jpg" | "png" | "webp" | "pdf"; mime: string };

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  signature.every((value, i) => bytes[offset + i] === value);

export function detectSlipKind(bytes: Uint8Array): SlipKind | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { ext: "jpg", mime: "image/jpeg" };
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { ext: "png", mime: "image/png" };
  }
  // "RIFF" .... "WEBP"
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return { ext: "webp", mime: "image/webp" };
  }
  // "%PDF-"
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return { ext: "pdf", mime: "application/pdf" };
  }
  return null;
}

export type SlipCheck =
  | { ok: true; kind: SlipKind }
  | { ok: false; code: "slip_missing" | "slip_too_large" | "slip_type" };

export function checkSlip(size: number, bytes: Uint8Array): SlipCheck {
  if (size <= 0 || bytes.length === 0) return { ok: false, code: "slip_missing" };
  if (size > SLIP_MAX_BYTES || bytes.length > SLIP_MAX_BYTES) {
    return { ok: false, code: "slip_too_large" };
  }
  const kind = detectSlipKind(bytes);
  return kind ? { ok: true, kind } : { ok: false, code: "slip_type" };
}

/** `<student id>/<random id>.<ext>`: the folder the storage policy and the database both require. */
export function slipObjectPath(studentId: string, id: string, kind: SlipKind): string {
  return `${studentId}/${id}.${kind.ext}`;
}
