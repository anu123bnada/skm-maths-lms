import { adminTr } from "@/lib/admin/tr";
import { ExternalLink, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, Field, SubmitButton } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Panel, StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { listClasses, listVenues } from "@/lib/admin/data";

import { addVenue, setVenueActive } from "./actions";

export const metadata: Metadata = { title: "Classes & timetable" };

const MODE_LABEL: Record<string, string> = {
  physical: "Physical",
  online: "Online",
  hybrid: "Physical + Online",
};

export default async function AdminClassesPage() {
  const tr = await adminTr();
  const [classes, venues] = await Promise.all([listClasses(), listVenues()]);

  return (
    <div>
      <AdminHeader
        title="Classes & timetable"
        description="Published classes and their weekly sessions appear on the Classes, grade and Timetable pages of the website."
        actions={
          <Button asChild>
            <Link href="/admin/classes/new">
              <Plus aria-hidden />
              {tr("New class")}
            </Link>
          </Button>
        }
      />

      <Panel title="Classes">
        {classes.length === 0 ? (
          <EmptyNote>
            {tr("No classes yet. Create the first one to start the timetable.")}
          </EmptyNote>
        ) : (
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="text-muted-foreground border-b text-xs">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-semibold sm:px-6">
                    {tr("Grade")}
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    {tr("Class")}
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    {tr("Mode / venue")}
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    {tr("Sessions")}
                  </th>
                  <th scope="col" className="px-5 py-2.5 font-semibold sm:px-6">
                    {tr("Status")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {classes.map((item) => (
                  <tr key={item.id} className="hover:bg-muted/50">
                    <td className="tabular px-5 py-3 font-bold sm:px-6">
                      {item.gradeLevel ?? "—"}
                    </td>
                    <td className="px-3 py-3">
                      <Link
                        href={`/admin/classes/${item.id}`}
                        className="text-primary font-semibold hover:underline"
                      >
                        {item.titleEn}
                      </Link>
                      <span lang="si" className="text-muted-foreground block text-xs">
                        {item.titleSi}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      {MODE_LABEL[item.mode] ?? item.mode}
                      {item.venue && (
                        <span className="text-muted-foreground block text-xs">{item.venue}</span>
                      )}
                    </td>
                    <td className="tabular px-3 py-3">{item.sessions}</td>
                    <td className="px-5 py-3 sm:px-6">
                      <StatusBadge status={item.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel
        title="Venues"
        description="Physical and hybrid classes need a venue. Deactivated venues stay attached to existing classes."
        className="mt-6"
      >
        {venues.length === 0 ? (
          <EmptyNote>{tr("No venues yet.")}</EmptyNote>
        ) : (
          <ul className="divide-y rounded-xl border">
            {venues.map((venue) => (
              <li
                key={venue.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold">
                    {venue.name}, {venue.town}{" "}
                    {!venue.isActive && <StatusBadge status="inactive" />}
                  </p>
                  {(venue.address || venue.mapUrl) && (
                    <p className="text-muted-foreground text-xs">
                      {venue.address}
                      {venue.mapUrl && (
                        <a
                          href={venue.mapUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary ml-2 inline-flex items-center gap-1 hover:underline"
                        >
                          {tr("Map")} <ExternalLink className="size-3" aria-hidden />
                        </a>
                      )}
                    </p>
                  )}
                </div>
                <ActionForm action={setVenueActive} compact>
                  <input type="hidden" name="id" value={venue.id} />
                  <input type="hidden" name="active" value={venue.isActive ? "false" : "true"} />
                  <SubmitButton size="sm" variant="outline">
                    {venue.isActive ? "Deactivate" : "Activate"}
                  </SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
        )}

        <details className="group mt-5 rounded-xl border">
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">
            {tr("Add a venue")}
          </summary>
          <div className="border-t p-4">
            <ActionForm action={addVenue}>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  name="name"
                  label="Name"
                  required
                  maxLength={120}
                  hint="e.g. the hall or institute name"
                />
                <Field name="town" label="Town" required maxLength={80} />
                <Field name="address" label="Address" maxLength={300} />
                <Field
                  name="map_url"
                  label="Map link"
                  type="url"
                  hint="Optional. Must start with https://"
                />
              </div>
              <SubmitButton>{tr("Add venue")}</SubmitButton>
            </ActionForm>
          </div>
        </details>
      </Panel>
    </div>
  );
}
