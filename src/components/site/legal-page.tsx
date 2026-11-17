import { TriangleAlert } from "lucide-react";

import { PageHero, Section } from "@/components/site/section";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

/** Date the draft legal text was last edited. Update it whenever the text changes. */
const LAST_UPDATED = new Date("2026-11-17T00:00:00Z");

export function LegalPage({
  doc,
  locale,
  t,
}: {
  doc: Dictionary["legal"]["privacy"];
  locale: Locale;
  t: Dictionary;
}) {
  const updated = new Intl.DateTimeFormat(locale === "si" ? "si-LK" : "en-GB", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(LAST_UPDATED);

  return (
    <>
      <PageHero title={doc.title} lead={doc.lead} />
      <Section>
        <div className="mx-auto max-w-3xl">
          <p
            role="note"
            className="border-warning/40 bg-warning/10 flex gap-3 rounded-2xl border p-5 text-sm"
          >
            <TriangleAlert className="text-warning mt-0.5 size-5 shrink-0" aria-hidden />
            {t.legal.draftNote}
          </p>
          <p className="text-muted-foreground mt-6 text-sm">
            {t.legal.updated}: <time dateTime="2026-11-17">{updated}</time>
          </p>
          <ol className="mt-8 space-y-8">
            {doc.sections.map((section, index) => (
              <li key={section.title}>
                <h2 className="flex gap-3 text-xl font-bold">
                  <span className="tabular text-primary">{index + 1}.</span>
                  {section.title}
                </h2>
                <p className="text-muted-foreground mt-3">{section.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </Section>
    </>
  );
}
