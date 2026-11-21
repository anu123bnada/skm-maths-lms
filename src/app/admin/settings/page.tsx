import { adminTr } from "@/lib/admin/tr";
import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";

import {
  ActionForm,
  Checkbox,
  Field,
  Select,
  SubmitButton,
  TextArea,
} from "@/components/admin/form";
import { AdminHeader, EmptyNote, Pair, Panel } from "@/components/admin/ui";
import { getSettings } from "@/lib/admin/data";
import { parseBankDetails } from "@/lib/billing/bank";
import { MAX_HIGHLIGHTS } from "@/lib/admin/validation";
import { requireAdmin } from "@/lib/auth/session";
import {
  cleanText,
  parseHighlights,
  parseQualifications,
  parseResources,
  safeHttpsUrl,
  toLocalized,
} from "@/lib/public-content";

import {
  addHighlight,
  addResource,
  removeHighlight,
  removeResource,
  saveBankDetails,
  saveQualifications,
  saveSiteInfo,
} from "./actions";

export const metadata: Metadata = { title: "Settings" };

const KIND_OPTIONS = [
  { value: "pdf", label: "PDF" },
  { value: "video", label: "Video" },
  { value: "link", label: "Link" },
];
const GRADE_OPTIONS = [6, 7, 8, 9, 10, 11].map((g) => ({ value: String(g), label: `Grade ${g}` }));

export default async function SettingsPage() {
  const tr = await adminTr();
  await requireAdmin();
  const settings = await getSettings();

  const bio = toLocalized(settings.get("teacher.bio"));
  const text = (key: string) => cleanText(settings.get(key)) ?? "";
  const bankRaw = settings.get("payments.bank_details");
  const bank = (
    bankRaw && typeof bankRaw === "object" ? (bankRaw as Record<string, unknown>) : {}
  ) as Record<string, unknown>;
  const bankField = (k: string) => cleanText(bank[k]) ?? "";
  const bankReady = parseBankDetails(bankRaw) !== null;
  const quals = parseQualifications(settings.get("teacher.qualifications"));
  const highlights = parseHighlights(settings.get("results.highlights"));
  const resources = parseResources(settings.get("resources.free"));

  return (
    <div>
      <AdminHeader
        title="Settings"
        description="Public facts shown on the website. Anything left empty is shown as “to be added”, never invented."
      />

      <div className="space-y-6">
        <Panel title="Teacher and contact details">
          <ActionForm action={saveSiteInfo}>
            <Pair>
              <TextArea
                name="teacher_bio_si"
                label="Biography (Sinhala)"
                lang="si"
                rows={6}
                maxLength={4000}
                defaultValue={bio.si ?? ""}
              />
              <TextArea
                name="teacher_bio_en"
                label="Biography (English)"
                rows={6}
                maxLength={4000}
                defaultValue={bio.en ?? ""}
              />
            </Pair>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                name="contact_phone"
                label="Phone"
                type="tel"
                defaultValue={text("contact.phone")}
                hint="e.g. 0771234567"
              />
              <Field
                name="contact_whatsapp"
                label="WhatsApp"
                type="tel"
                defaultValue={text("contact.whatsapp")}
              />
              <Field
                name="contact_email"
                label="Email"
                type="email"
                defaultValue={text("contact.email")}
              />
              <Field
                name="contact_address"
                label="Address"
                maxLength={300}
                defaultValue={text("contact.address")}
              />
              <Field
                name="social_youtube"
                label="YouTube link"
                type="url"
                defaultValue={safeHttpsUrl(settings.get("social.youtube")) ?? ""}
                hint="Full https:// link"
              />
              <Field
                name="social_facebook"
                label="Facebook link"
                type="url"
                defaultValue={safeHttpsUrl(settings.get("social.facebook")) ?? ""}
                hint="Full https:// link"
              />
            </div>
            <SubmitButton>{tr("Save details")}</SubmitButton>
          </ActionForm>
        </Panel>

        <Panel
          title="Qualifications and experience"
          description="Shown on the public About page. One per line; line 1 in English matches line 1 in Sinhala. Enter only what you can prove: nothing is filled in for you."
        >
          <ActionForm action={saveQualifications}>
            <Pair>
              <TextArea
                name="qualifications_si"
                label="Qualifications (Sinhala)"
                lang="si"
                rows={6}
                defaultValue={quals.map((q) => q.si ?? "").join("\n")}
              />
              <TextArea
                name="qualifications_en"
                label="Qualifications (English)"
                rows={6}
                defaultValue={quals.map((q) => q.en ?? "").join("\n")}
              />
            </Pair>
            <SubmitButton>{tr("Save qualifications")}</SubmitButton>
          </ActionForm>
        </Panel>

        <Panel
          title="Bank details for fee payments"
          description={
            bankReady
              ? "Shown to signed-in students when they pay by bank transfer. Never shown on the public website."
              : "Not set yet: students cannot be told where to pay until you enter the real account. Never shown on the public website."
          }
        >
          <ActionForm action={saveBankDetails}>
            <Pair>
              <Field
                name="bank"
                label="Bank"
                required
                defaultValue={bankField("bank")}
                maxLength={80}
              />
              <Field
                name="branch"
                label="Branch"
                required
                defaultValue={bankField("branch")}
                maxLength={80}
              />
              <Field
                name="account_name"
                label="Account name"
                required
                defaultValue={bankField("account_name")}
                maxLength={120}
              />
              <Field
                name="account_no"
                label="Account number"
                required
                inputMode="numeric"
                defaultValue={bankField("account_no")}
              />
            </Pair>
            <SubmitButton>{tr("Save bank details")}</SubmitButton>
          </ActionForm>
        </Panel>

        <Panel
          title="Results figures"
          description={`Headline figures for the Results section, e.g. “42 · A passes, O/L 2026”. Up to ${MAX_HIGHLIGHTS}. Only add results you have verified.`}
        >
          {highlights.length === 0 ? (
            <EmptyNote>
              {tr("None yet. The website shows “Results will be published here”.")}
            </EmptyNote>
          ) : (
            <ul className="divide-y rounded-xl border">
              {highlights.map((item, index) => (
                <li
                  key={index}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <span className="tabular text-primary mr-3 text-xl font-black">
                      {item.value}
                    </span>
                    <span lang="si">{item.label.si}</span>
                    {item.label.en && (
                      <span className="text-muted-foreground"> · {item.label.en}</span>
                    )}
                  </div>
                  <ActionForm action={removeHighlight} compact>
                    <input type="hidden" name="index" value={index} />
                    <SubmitButton
                      size="sm"
                      variant="ghost"
                      confirm="Remove this figure from the website?"
                    >
                      {tr("Remove")}
                    </SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
          )}

          {highlights.length < MAX_HIGHLIGHTS && (
            <div className="mt-5 border-t pt-5">
              <ActionForm action={addHighlight}>
                <div className="grid gap-5 sm:grid-cols-[8rem_1fr_1fr]">
                  <Field
                    name="value"
                    label="Figure"
                    required
                    maxLength={20}
                    hint="e.g. 42 or 95%"
                  />
                  <Field name="label_si" label="Label (Sinhala)" lang="si" maxLength={120} />
                  <Field name="label_en" label="Label (English)" maxLength={120} />
                </div>
                <Checkbox
                  name="verified"
                  label="I confirm this result has been verified against official results."
                />
                <SubmitButton>{tr("Add figure")}</SubmitButton>
              </ActionForm>
            </div>
          )}
        </Panel>

        <Panel
          title="Free resources"
          description="Links on the Resources page. Files must already be hosted somewhere public, at an https:// link."
        >
          {resources.length === 0 ? (
            <EmptyNote>
              {tr("None yet. The Resources page shows “Free resources are on the way”.")}
            </EmptyNote>
          ) : (
            <ul className="divide-y rounded-xl border">
              {resources.map((item, index) => (
                <li
                  key={index}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">
                      <span lang="si">{item.title.si}</span>
                      {item.title.en && (
                        <span className="text-muted-foreground font-normal">
                          {" "}
                          · {item.title.en}
                        </span>
                      )}
                    </p>
                    <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                      <span className="uppercase">{item.kind}</span>
                      {item.grade !== null && <span>Grade {item.grade}</span>}
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary inline-flex max-w-full items-center gap-1 truncate hover:underline"
                      >
                        {tr("Open")} <ExternalLink className="size-3" aria-hidden />
                      </a>
                    </p>
                  </div>
                  <ActionForm action={removeResource} compact>
                    <input type="hidden" name="index" value={index} />
                    <SubmitButton size="sm" variant="ghost" confirm="Remove this resource?">
                      {tr("Remove")}
                    </SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5 border-t pt-5">
            <ActionForm action={addResource}>
              <Pair>
                <Field name="title_si" label="Title (Sinhala)" lang="si" maxLength={160} />
                <Field name="title_en" label="Title (English)" maxLength={160} />
              </Pair>
              <div className="grid gap-5 sm:grid-cols-[1fr_9rem_9rem]">
                <Field name="url" label="Link" type="url" required hint="https:// only" />
                <Select
                  name="kind"
                  label="Type"
                  required
                  options={KIND_OPTIONS}
                  defaultValue="pdf"
                />
                <Select
                  name="grade"
                  label="Grade"
                  options={GRADE_OPTIONS}
                  placeholder="All grades"
                />
              </div>
              <SubmitButton>{tr("Add resource")}</SubmitButton>
            </ActionForm>
          </div>
        </Panel>
      </div>
    </div>
  );
}
