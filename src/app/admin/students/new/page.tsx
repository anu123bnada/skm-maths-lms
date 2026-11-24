import type { Metadata } from "next";

import { ActionForm, Checkbox, Field, Select, SubmitButton } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Panel, Pair } from "@/components/admin/ui";
import { getClassFormOptions } from "@/lib/admin/data";
import { requirePortal } from "@/lib/auth/session";

import { createStudent } from "../actions";

export const metadata: Metadata = { title: "Add student" };

const RELATIONSHIPS = [
  { value: "mother", label: "Mother" },
  { value: "father", label: "Father" },
  { value: "guardian", label: "Guardian" },
  { value: "other", label: "Other" },
];

export default async function NewStudentPage() {
  await requirePortal("admin");
  const options = await getClassFormOptions();

  return (
    <div>
      <AdminHeader
        title="Add student"
        description="Register a student who has no Gmail or phone login. The student gets a permanent record now, can receive marks, and can activate a login later."
        back={{ href: "/admin/students", label: "All students" }}
      />
      <Panel>
        {options.years.length === 0 || options.grades.length === 0 ? (
          <EmptyNote>No academic years or grades exist yet.</EmptyNote>
        ) : (
          <ActionForm action={createStudent}>
            <Pair>
              <Field name="full_name" label="Full name" required maxLength={120} />
              <Field
                name="admission_no"
                label="Admission number"
                hint="Optional, e.g. SKM-2027-001. Must be unique."
                maxLength={30}
              />
            </Pair>
            <Pair>
              <Select
                name="grade_id"
                label="Grade"
                required
                options={options.grades}
                placeholder="Choose…"
              />
              <Select
                name="academic_year_id"
                label="Academic year"
                required
                options={options.years}
                placeholder="Choose…"
              />
            </Pair>
            <Pair>
              <Field name="school" label="School" maxLength={160} />
              <Field
                name="student_phone"
                label="Student phone"
                type="tel"
                hint="Optional. Not used to sign in."
              />
            </Pair>

            <h2 className="mt-2 text-base font-bold">Guardian</h2>
            <Pair>
              <Field name="guardian_name" label="Guardian name" required maxLength={120} />
              <Select
                name="guardian_relationship"
                label="Relationship"
                options={RELATIONSHIPS}
                defaultValue="mother"
              />
            </Pair>
            <Pair>
              <Field
                name="guardian_phone"
                label="Guardian mobile (SMS)"
                type="tel"
                required
                hint="Reports and notifications go here once messaging is configured."
              />
              <Field
                name="guardian_whatsapp"
                label="Guardian WhatsApp"
                type="tel"
                hint="Optional."
              />
            </Pair>
            <Field name="guardian_email" label="Guardian email" type="email" hint="Optional." />

            <Checkbox
              name="confirm_duplicate"
              label="This is a different student even if the name, grade and guardian phone match an existing record."
            />
            <SubmitButton>Add student</SubmitButton>
          </ActionForm>
        )}
      </Panel>
    </div>
  );
}
