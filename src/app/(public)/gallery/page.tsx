import { Images } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";

import { EmptyState, PageHero, Section } from "@/components/site/section";
import { getI18n } from "@/i18n/server";
import { pageMetadata } from "@/lib/public-seo";
import { pick } from "@/lib/public-content";
import { getGallery } from "@/lib/public-data";

export const metadata: Metadata = pageMetadata({
  title: "Gallery",
  description: "Photos from the class.",
  path: "/gallery",
});

export default async function GalleryPage() {
  const [{ locale, t }, items] = await Promise.all([getI18n(), getGallery()]);
  const page = t.galleryPage;

  return (
    <>
      <PageHero eyebrow={page.eyebrow} title={page.title} lead={page.lead} />
      <Section>
        {items.length > 0 ? (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => {
              const caption = pick(locale, item.caption);
              return (
                <li key={item.id}>
                  <figure className="bg-card shadow-card reveal overflow-hidden rounded-2xl border">
                    <div className="bg-muted relative aspect-[4/3]">
                      <Image
                        src={item.imageUrl}
                        alt={caption}
                        fill
                        sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                        className="object-cover"
                      />
                    </div>
                    {caption && <figcaption className="p-4 text-sm">{caption}</figcaption>}
                  </figure>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            headingLevel={2}
            icon={Images}
            title={page.emptyTitle}
            body={page.emptyBody}
          />
        )}
      </Section>
    </>
  );
}
