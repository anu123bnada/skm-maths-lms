import { adminTr } from "@/lib/admin/tr";
import type { Metadata } from "next";
import Image from "next/image";

import { ActionForm, Checkbox, Field, SubmitButton } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Pair, Panel, StatusBadge } from "@/components/admin/ui";
import { listGallery } from "@/lib/admin/data";

import { deleteGalleryItem, updateGalleryItem, uploadGalleryItem } from "../actions";

export const metadata: Metadata = { title: "Gallery" };

function GalleryFields({ values = {} }: { values?: Record<string, string> }) {
  return (
    <>
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <Pair>
        <Field
          name="caption_si"
          label="Caption (Sinhala)"
          lang="si"
          maxLength={200}
          defaultValue={values.caption_si}
        />
        <Field
          name="caption_en"
          label="Caption (English)"
          maxLength={200}
          defaultValue={values.caption_en}
        />
      </Pair>
      <div className="flex flex-wrap items-end gap-6">
        <Field name="taken_on" label="Date taken" type="date" defaultValue={values.taken_on} />
        <Field
          name="sort_order"
          label="Order"
          type="number"
          inputMode="numeric"
          className="w-28"
          defaultValue={values.sort_order || "0"}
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

export default async function GalleryAdminPage() {
  const tr = await adminTr();
  const items = await listGallery();

  return (
    <div>
      <AdminHeader
        title="Gallery"
        description="Photos are stored in the public-media bucket, so anyone with the link can view them even before they are published here. Only upload photos you have permission to share."
        back={{ href: "/admin/site-content", label: "Website content" }}
      />

      <Panel title="Upload a photo">
        {/* React sends function-action forms as multipart automatically, so files work. */}
        <ActionForm action={uploadGalleryItem}>
          <Field
            name="image"
            label="Photo"
            type="file"
            required
            accept="image/jpeg,image/png,image/webp,image/avif"
            hint="JPEG, PNG, WebP or AVIF, up to 5 MB."
          />
          <GalleryFields />
          <SubmitButton>{tr("Upload photo")}</SubmitButton>
        </ActionForm>
      </Panel>

      <Panel title={`Photos (${items.length})`} className="mt-6">
        {items.length === 0 ? (
          <EmptyNote>{tr("No photos yet.")}</EmptyNote>
        ) : (
          <ul className="grid gap-4 lg:grid-cols-2">
            {items.map((item) => (
              <li key={item.id} className="overflow-hidden rounded-xl border">
                <div className="bg-muted relative aspect-[16/9]">
                  <Image
                    src={item.imageUrl}
                    alt={item.caption_en || item.caption_si || "Gallery photo"}
                    fill
                    sizes="(min-width: 1024px) 40vw, 100vw"
                    className="object-cover"
                  />
                  <span className="absolute top-3 right-3">
                    <StatusBadge status={item.is_published === "on" ? "published" : "hidden"} />
                  </span>
                </div>
                <div className="space-y-4 p-4">
                  <ActionForm action={updateGalleryItem}>
                    <GalleryFields values={item} />
                    <SubmitButton size="sm">{tr("Save")}</SubmitButton>
                  </ActionForm>
                  <ActionForm action={deleteGalleryItem} compact>
                    <input type="hidden" name="id" value={item.id} />
                    <SubmitButton
                      size="sm"
                      variant="ghost"
                      confirm="Delete this photo? The file is removed too."
                    >
                      {tr("Delete photo")}
                    </SubmitButton>
                  </ActionForm>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
