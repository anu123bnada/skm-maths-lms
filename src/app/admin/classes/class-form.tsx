import { ActionForm, Field, Select, SubmitButton, TextArea } from "@/components/admin/form";
import { Pair } from "@/components/admin/ui";
import type { Option } from "@/lib/admin/data";

import { saveClass } from "./actions";

const MODE_OPTIONS = [
  { value: "physical", label: "Physical" },
  { value: "online", label: "Online" },
  { value: "hybrid", label: "Physical + Online" },
];
const STATUS_OPTIONS = [
  { value: "draft", label: "Draft — hidden from the website" },
  { value: "published", label: "Published — shown on the website" },
  { value: "archived", label: "Archived — hidden, kept for records" },
];
const MEDIUM_OPTIONS = [
  { value: "si", label: "Sinhala" },
  { value: "en", label: "English" },
];

/** Create (no `values.id`) or edit a class. */
export function ClassForm({
  values = {},
  options,
}: {
  values?: Record<string, string>;
  options: { years: Option[]; grades: Option[]; venues: Option[] };
}) {
  const editing = Boolean(values.id);

  return (
    <ActionForm action={saveClass}>
      {editing && <input type="hidden" name="id" value={values.id} />}

      <div className="grid gap-5 sm:grid-cols-3">
        <Select
          name="grade_id"
          label="Grade"
          required
          options={options.grades}
          placeholder="Choose…"
          defaultValue={values.grade_id}
        />
        <Select
          name="academic_year_id"
          label="Academic year"
          required
          options={options.years}
          placeholder="Choose…"
          defaultValue={values.academic_year_id}
        />
        <Select
          name="status"
          label="Status"
          required
          options={STATUS_OPTIONS}
          defaultValue={values.status || "draft"}
        />
      </div>

      <Pair>
        <Field
          name="title_en"
          label="Title (English)"
          required
          maxLength={160}
          defaultValue={values.title_en}
        />
        <Field
          name="title_si"
          label="Title (Sinhala)"
          lang="si"
          required
          maxLength={160}
          defaultValue={values.title_si}
        />
      </Pair>

      <Field
        name="slug"
        label="URL slug"
        required
        maxLength={80}
        defaultValue={values.slug}
        hint="Unique, lowercase, hyphens only — e.g. grade-10-online-2027."
        pattern="[a-z0-9]+(-[a-z0-9]+)*"
      />

      <Pair>
        <TextArea
          name="description_en"
          label="Description (English)"
          maxLength={2000}
          defaultValue={values.description_en}
        />
        <TextArea
          name="description_si"
          label="Description (Sinhala)"
          lang="si"
          maxLength={2000}
          defaultValue={values.description_si}
        />
      </Pair>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Select
          name="mode"
          label="Mode"
          required
          options={MODE_OPTIONS}
          defaultValue={values.mode || "physical"}
        />
        <Select
          name="venue_id"
          label="Venue"
          options={options.venues}
          placeholder="No venue (online only)"
          defaultValue={values.venue_id}
          hint="Required for physical and hybrid classes."
        />
        <Select
          name="medium"
          label="Medium"
          required
          options={MEDIUM_OPTIONS}
          defaultValue={values.medium || "si"}
        />
        <Field
          name="capacity"
          label="Capacity"
          type="number"
          inputMode="numeric"
          min={1}
          defaultValue={values.capacity}
          hint="Leave empty for no limit."
        />
      </div>

      <SubmitButton>{editing ? "Save changes" : "Create class"}</SubmitButton>
    </ActionForm>
  );
}
