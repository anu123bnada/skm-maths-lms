import { adminTr } from "@/lib/admin/tr";
import type { Metadata } from "next";

import { ActionForm, Checkbox, Field, SubmitButton, TextArea } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Pair, Panel, StatusBadge } from "@/components/admin/ui";
import { listFaqs } from "@/lib/admin/data";

import { deleteFaq, saveFaq } from "../actions";

export const metadata: Metadata = { title: "FAQs" };

function FaqFields({ values = {} }: { values?: Record<string, string> }) {
  return (
    <>
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <Pair>
        <Field
          name="question_si"
          label="Question (Sinhala)"
          lang="si"
          required
          maxLength={300}
          defaultValue={values.question_si}
        />
        <Field
          name="question_en"
          label="Question (English)"
          required
          maxLength={300}
          defaultValue={values.question_en}
        />
      </Pair>
      <Pair>
        <TextArea
          name="answer_si"
          label="Answer (Sinhala)"
          lang="si"
          required
          maxLength={3000}
          defaultValue={values.answer_si}
        />
        <TextArea
          name="answer_en"
          label="Answer (English)"
          required
          maxLength={3000}
          defaultValue={values.answer_en}
        />
      </Pair>
      <div className="flex flex-wrap items-end gap-6">
        <Field
          name="sort_order"
          label="Order"
          type="number"
          inputMode="numeric"
          className="w-28"
          defaultValue={values.sort_order || "0"}
          hint="Lower comes first."
        />
        <Checkbox
          name="is_published"
          label="Published on the website"
          defaultChecked={values.is_published === "on"}
          className="pb-2"
        />
      </div>
    </>
  );
}

export default async function FaqsPage() {
  const tr = await adminTr();
  const faqs = await listFaqs();

  return (
    <div>
      <AdminHeader
        title="FAQs"
        description="Both languages are required, so the question reads correctly whichever language a visitor chooses."
        back={{ href: "/admin/site-content", label: "Website content" }}
      />

      <Panel title={`Questions (${faqs.length})`}>
        {faqs.length === 0 ? (
          <EmptyNote>
            {tr("No questions yet. The website is showing its six built-in answers.")}
          </EmptyNote>
        ) : (
          <ul className="space-y-3">
            {faqs.map((faq) => (
              <li key={faq.id}>
                <details className="rounded-xl border">
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <span className="font-semibold" lang="si">
                      {faq.question_si}
                    </span>
                    <StatusBadge status={faq.is_published === "on" ? "published" : "draft"} />
                  </summary>
                  <div className="space-y-4 border-t p-4">
                    <ActionForm action={saveFaq}>
                      <FaqFields values={faq} />
                      <SubmitButton>{tr("Save")}</SubmitButton>
                    </ActionForm>
                    <ActionForm action={deleteFaq} compact>
                      <input type="hidden" name="id" value={faq.id} />
                      <SubmitButton size="sm" variant="ghost" confirm="Delete this question?">
                        {tr("Delete question")}
                      </SubmitButton>
                    </ActionForm>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Add a question" className="mt-6">
        <ActionForm action={saveFaq}>
          <FaqFields />
          <SubmitButton>{tr("Add question")}</SubmitButton>
        </ActionForm>
      </Panel>
    </div>
  );
}
