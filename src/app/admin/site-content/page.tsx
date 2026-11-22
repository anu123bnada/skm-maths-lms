import { ArrowRight, Images, MessageSquareQuote, MessagesSquare } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { AdminHeader } from "@/components/admin/ui";
import { adminTr } from "@/lib/admin/tr";

export const metadata: Metadata = { title: "Website content" };

const SECTIONS = [
  {
    href: "/admin/site-content/faqs",
    icon: MessagesSquare,
    title: "FAQs",
    body: "Questions and answers on the homepage and FAQ page. Until one is published, the website shows six built-in answers.",
  },
  {
    href: "/admin/site-content/testimonials",
    icon: MessageSquareQuote,
    title: "Testimonials",
    body: "Student quotes. Publishing requires recorded consent. The homepage section is hidden until one is published.",
  },
  {
    href: "/admin/site-content/gallery",
    icon: Images,
    title: "Gallery",
    body: "Class photos for the gallery page.",
  },
] as const;

export default async function SiteContentPage() {
  const tr = await adminTr();
  return (
    <div>
      <AdminHeader
        title="Website content"
        description="Changes appear on the public website as soon as they are saved. Results figures, free resources, the teacher's biography and contact details are under Settings (admin only)."
      />
      <ul className="grid gap-4 md:grid-cols-3">
        {SECTIONS.map((section) => (
          <li key={section.href}>
            <Link
              href={section.href}
              className="group bg-card shadow-card hover:border-primary/40 flex h-full flex-col rounded-2xl border p-6 transition-colors"
            >
              <span className="bg-secondary text-primary grid size-11 place-items-center rounded-xl">
                <section.icon className="size-5" aria-hidden />
              </span>
              <h2 className="mt-4 text-lg font-bold">{tr(section.title)}</h2>
              <p className="text-muted-foreground mt-1.5 flex-1 text-sm">{tr(section.body)}</p>
              <span className="text-primary mt-4 inline-flex items-center gap-1.5 text-sm font-semibold">
                {tr("Manage")}{" "}
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
