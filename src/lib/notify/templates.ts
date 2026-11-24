/**
 * Message templates in Sinhala and English. A message never contains a mark: it only says that
 * something is ready and gives a private link; the report itself needs a one-time code.
 *
 * WhatsApp requires each business-initiated message to be an APPROVED template. The names below
 * (skm_<template>_<language>) and their placeholders are what must be submitted for approval
 * (docs/notifications.md lists the exact texts). The Sinhala wording needs a native-speaker proofread.
 */
export type Language = "si" | "en";
export type IntentKind = "marks_published" | "marks_corrected" | "report_link" | "test";

export const INTENT_KINDS: readonly IntentKind[] = [
  "marks_published",
  "marks_corrected",
  "report_link",
  "test",
];

type Rendered = { body: string; params: string[] };

const who = (name: string) => (name ? ` (${name})` : "");

/** `link` is generated fresh at dispatch time and used once: it is never stored with the job. */
export function renderIntent(
  kind: IntentKind,
  input: { language: Language; link: string; firstName: string },
): Rendered {
  const { language: l, link, firstName } = input;
  const n = who(firstName);
  const params = [firstName, link];
  switch (kind) {
    case "marks_published":
      return {
        params,
        body:
          l === "si"
            ? `ඔබේ දරුවාගේ${n} නව ප්‍රතිඵල ප්‍රකාශ කර ඇත: ${link}`
            : `New results have been published for your child${n}: ${link}`,
      };
    case "marks_corrected":
      return {
        params,
        body:
          l === "si"
            ? `ඔබේ දරුවාගේ${n} ප්‍රතිඵලයක් නිවැරදි කර ඇත: ${link}`
            : `A result for your child${n} was corrected: ${link}`,
      };
    case "report_link":
      return {
        params,
        body:
          l === "si"
            ? `ඔබේ දරුවාගේ${n} වාර්තාව බැලීමට: ${link}`
            : `View your child's${n} report: ${link}`,
      };
    case "test":
      return { params, body: l === "si" ? `පරීක්ෂණ පණිවිඩය: ${link}` : `Test message: ${link}` };
  }
}

/** The texts to submit to WhatsApp for approval, derived from the same renderer. */
export function approvalTexts(): { name: string; language: Language; text: string }[] {
  const out: { name: string; language: Language; text: string }[] = [];
  for (const kind of INTENT_KINDS.filter((k) => k !== "test")) {
    for (const language of ["si", "en"] as const) {
      const text = renderIntent(kind, { language, link: "{{2}}", firstName: "{{1}}" }).body;
      out.push({ name: `skm_${kind}_${language}`, language, text });
    }
  }
  return out;
}
