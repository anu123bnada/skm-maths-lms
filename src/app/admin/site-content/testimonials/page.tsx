import { adminTr } from "@/lib/admin/tr";
import type { Metadata } from "next";

import { ActionForm, Checkbox, Field, SubmitButton, TextArea } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Pair, Panel, StatusBadge } from "@/components/admin/ui";
import { listTestimonials } from "@/lib/admin/data";

import { deleteTestimonial, saveTestimonial } from "../actions";

export const metadata: Metadata = { title: "Testimonials" };

function TestimonialFields({ values = {} }: { values?: Record<string, string> }) {
  return (
    <>
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          name="student_name"
          label="Student name"
          required
          maxLength={120}
          defaultValue={values.student_name}
        />
        <Field
          name="headline"
          label="Result line"
          maxLength={80}
          defaultValue={values.headline}
          hint="Optional, e.g. O/L 2026 · A. Only real, verified results."
        />
      </div>
      <Pair>
        <TextArea
          name="quote_si"
          label="Quote (Sinhala)"
          lang="si"
          maxLength={1500}
          defaultValue={values.quote_si}
        />
        <TextArea
          name="quote_en"
          label="Quote (English)"
          maxLength={1500}
          defaultValue={values.quote_en}
          hint="At least one language is required."
        />
      </Pair>
      <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-end sm:gap-6">
        <Field
          name="sort_order"
          label="Order"
          type="number"
          inputMode="numeric"
          className="w-28"
          defaultValue={values.sort_order || "0"}
        />
        <div className="space-y-3 pb-1">
          <Checkbox
            name="consent_recorded"
            label="Consent recorded"
            hint="The student (or a guardian, for a minor) has agreed to this being published."
            defaultChecked={values.consent_recorded === "on"}
          />
          <Checkbox
            name="is_published"
            label="Published on the website"
            defaultChecked={values.is_published === "on"}
          />
        </div>
      </div>
    </>
  );
}

export default async function TestimonialsPage() {
  const tr = await adminTr();
  const testimonials = await listTestimonials();

  return (
    <div>
      <AdminHeader
        title="Testimonials"
        description="Only real quotes from real students. A testimonial cannot be published until consent is recorded; the database enforces this too."
        back={{ href: "/admin/site-content", label: "Website content" }}
      />

      <Panel title={`Testimonials (${testimonials.length})`}>
        {testimonials.length === 0 ? (
          <EmptyNote>
            {tr("No testimonials yet. The homepage section stays hidden until one is published.")}
          </EmptyNote>
        ) : (
          <ul className="space-y-3">
            {testimonials.map((item) => (
              <li key={item.id}>
                <details className="rounded-xl border">
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <span className="font-semibold">
                      {item.student_name}
                      {item.headline && (
                        <span className="text-muted-foreground font-normal">
                          {" "}
                          · {item.headline}
                        </span>
                      )}
                    </span>
                    <span className="flex gap-2">
                      {item.consent_recorded !== "on" && (
                        <StatusBadge status="draft" label="No consent" />
                      )}
                      <StatusBadge status={item.is_published === "on" ? "published" : "hidden"} />
                    </span>
                  </summary>
                  <div className="space-y-4 border-t p-4">
                    <ActionForm action={saveTestimonial}>
                      <TestimonialFields values={item} />
                      <SubmitButton>{tr("Save")}</SubmitButton>
                    </ActionForm>
                    <ActionForm action={deleteTestimonial} compact>
                      <input type="hidden" name="id" value={item.id} />
                      <SubmitButton size="sm" variant="ghost" confirm="Delete this testimonial?">
                        {tr("Delete testimonial")}
                      </SubmitButton>
                    </ActionForm>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Add a testimonial" className="mt-6">
        <ActionForm action={saveTestimonial}>
          <TestimonialFields />
          <SubmitButton>{tr("Add testimonial")}</SubmitButton>
        </ActionForm>
      </Panel>
    </div>
  );
}
