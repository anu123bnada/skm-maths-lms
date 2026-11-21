import { adminTr } from "@/lib/admin/tr";
import type { Metadata } from "next";

import { AdminHeader, EmptyNote, Panel } from "@/components/admin/ui";
import { getClassFormOptions } from "@/lib/admin/data";

import { ClassForm } from "../class-form";

export const metadata: Metadata = { title: "New class" };

export default async function NewClassPage() {
  const tr = await adminTr();
  const options = await getClassFormOptions();

  return (
    <div>
      <AdminHeader
        title="New class"
        description="Classes start as drafts. Add the weekly sessions after creating it, then publish."
        back={{ href: "/admin/classes", label: "All classes" }}
      />
      <Panel>
        {options.years.length === 0 || options.grades.length === 0 ? (
          <EmptyNote>
            {tr("No academic years or grades exist yet. Run")} <code>supabase/seed.sql</code> on the
            database first (see the README).
          </EmptyNote>
        ) : (
          <ClassForm options={options} />
        )}
      </Panel>
    </div>
  );
}
