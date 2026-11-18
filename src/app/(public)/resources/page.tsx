import { ArrowUpRight, CirclePlay, FileText, FolderOpen, Info, Link2 } from "lucide-react";
import type { Metadata } from "next";

import { CtaBand } from "@/components/site/content-blocks";
import { EmptyState, PageHero, Section } from "@/components/site/section";
import { getI18n } from "@/i18n/server";
import { pageMetadata } from "@/lib/public-seo";
import { pick } from "@/lib/public-content";
import { getSiteInfo } from "@/lib/public-data";

export const metadata: Metadata = pageMetadata({
  title: "Free resources",
  description: "Free mathematics papers, notes and videos for Grade 6–11 students.",
  path: "/resources",
});

const KIND_ICONS = { pdf: FileText, video: CirclePlay, link: Link2 } as const;

export default async function ResourcesPage() {
  const [{ locale, t }, info] = await Promise.all([getI18n(), getSiteInfo()]);
  const page = t.resourcesPage;

  return (
    <>
      <PageHero eyebrow={page.eyebrow} title={page.title} lead={page.lead} />

      <Section>
        {info.resources.length > 0 ? (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {info.resources.map((resource) => {
              const Icon = KIND_ICONS[resource.kind];
              return (
                <li key={resource.url}>
                  <a
                    href={resource.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group bg-card shadow-card hover:shadow-lift hover:border-primary/40 reveal flex h-full flex-col rounded-2xl border p-6 transition-[box-shadow,border-color,transform] duration-300 hover:-translate-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="bg-secondary text-primary grid size-12 place-items-center rounded-2xl">
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <span className="text-muted-foreground flex items-center gap-2 text-xs font-semibold">
                        {resource.grade !== null && (
                          <span className="tabular">
                            {t.common.grade} {resource.grade}
                          </span>
                        )}
                        <span className="bg-secondary rounded-full px-2.5 py-0.5">
                          {page.kinds[resource.kind]}
                        </span>
                      </span>
                    </div>
                    <h2 className="mt-5 flex-1 text-lg font-bold">
                      {pick(locale, resource.title)}
                    </h2>
                    <span className="text-primary mt-5 flex items-center gap-1.5 text-sm font-semibold">
                      {page.open}
                      <ArrowUpRight className="size-4" aria-hidden />
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            headingLevel={2}
            icon={FolderOpen}
            title={page.emptyTitle}
            body={page.emptyBody}
          />
        )}

        <p className="bg-secondary reveal mt-8 flex gap-3 rounded-2xl p-5 text-sm">
          <Info className="text-primary mt-0.5 size-5 shrink-0" aria-hidden />
          {page.portalNote}
        </p>
      </Section>

      <CtaBand t={t} />
    </>
  );
}
