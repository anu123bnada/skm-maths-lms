import { ArrowRight, ChevronDown, Quote, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { pick, type Highlight } from "@/lib/public-content";
import type { PublicFaq, PublicTestimonial } from "@/lib/public-data";
import { cn } from "@/lib/utils";

/**
 * Framed stand-in for the teacher portrait. PLACEHOLDER: replace the inner
 * block with next/image when `site.teacher.photoSrc` is supplied.
 */
export function PortraitPlaceholder({
  label,
  note,
  className,
}: {
  label: string;
  note: string;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label={`${label} — ${note}`}
      className={cn(
        "relative aspect-[4/5] overflow-hidden rounded-[2rem] border border-white/15 bg-gradient-to-b from-white/[0.12] to-white/[0.02] p-2 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.7)]",
        className,
      )}
    >
      <div className="from-midnight-soft to-midnight relative grid size-full place-items-center overflow-hidden rounded-[1.6rem] bg-gradient-to-b">
        <div
          aria-hidden
          className="bg-royal/40 animate-pulse-soft absolute -top-10 left-1/2 size-64 -translate-x-1/2 rounded-full blur-3xl"
        />
        <UserRound className="relative size-28 text-white/20" strokeWidth={1} aria-hidden />
        <div className="absolute inset-x-4 bottom-4 rounded-2xl border border-white/10 bg-black/25 px-4 py-3 text-center backdrop-blur">
          <p className="text-sm font-semibold text-white">{label}</p>
          <p className="text-xs text-white/60">{note}</p>
        </div>
      </div>
    </div>
  );
}

/** The real portrait when an admin has uploaded one, otherwise the framed placeholder. */
export function TeacherPortrait({
  src,
  name,
  label,
  note,
  priority,
}: {
  src: string | null;
  name: string;
  label: string;
  note: string;
  priority?: boolean;
}) {
  if (!src) return <PortraitPlaceholder label={label} note={note} />;
  return (
    <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] border border-white/15 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.7)]">
      <Image
        src={src}
        alt={name}
        fill
        priority={priority}
        sizes="(min-width: 1024px) 28rem, 24rem"
        className="object-cover"
      />
    </div>
  );
}

/** Verified headline figures. Rendered only when an admin has supplied them. */
export function HighlightGrid({ highlights, locale }: { highlights: Highlight[]; locale: Locale }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {highlights.map((item, index) => (
        <div key={index} className="glass reveal rounded-2xl p-6">
          <dd className="tabular text-gradient-sky text-5xl font-black">{item.value}</dd>
          <dt className="mt-2 text-sm text-white/70">{pick(locale, item.label)}</dt>
        </div>
      ))}
    </dl>
  );
}

export function TestimonialCard({ item, locale }: { item: PublicTestimonial; locale: Locale }) {
  return (
    <figure className="bg-card shadow-card reveal flex h-full flex-col rounded-2xl border p-6">
      <Quote className="text-sky size-8" aria-hidden />
      <blockquote className="mt-4 flex-1 text-[0.9375rem]">{pick(locale, item.quote)}</blockquote>
      <figcaption className="mt-6 flex items-center gap-3 border-t pt-4">
        <span
          aria-hidden
          className="bg-midnight grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold text-white"
        >
          {item.studentName.trim().charAt(0).toUpperCase()}
        </span>
        <span>
          <span className="block text-sm font-bold">{item.studentName}</span>
          {item.headline && (
            <span className="text-muted-foreground block text-xs">{item.headline}</span>
          )}
        </span>
      </figcaption>
    </figure>
  );
}

export type FaqEntry = { id: string; question: string; answer: string };

/** Admin-published FAQs when there are any; otherwise the built-in defaults. */
export function resolveFaqs(published: PublicFaq[], locale: Locale, t: Dictionary): FaqEntry[] {
  const fromDb = published
    .map((faq) => ({
      id: faq.id,
      question: pick(locale, faq.question),
      answer: pick(locale, faq.answer),
    }))
    .filter((faq) => faq.question && faq.answer);
  if (fromDb.length > 0) return fromDb;
  return t.faq.defaults.map((faq, index) => ({
    id: `default-${index}`,
    question: faq.q,
    answer: faq.a,
  }));
}

/**
 * Accordion built on <details>/<summary>: keyboard and screen-reader support
 * come from the browser, and it works without JavaScript. Sharing a `name`
 * makes the group exclusive in browsers that support it.
 */
export function FaqList({ faqs }: { faqs: FaqEntry[] }) {
  return (
    <div className="reveal space-y-3">
      {faqs.map((faq, index) => (
        <details
          key={faq.id}
          name="faq"
          open={index === 0}
          className="group bg-card shadow-card open:border-primary/40 rounded-2xl border transition-colors"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-6 py-5 font-semibold [&::-webkit-details-marker]:hidden">
            {faq.question}
            <ChevronDown
              className="text-primary size-5 shrink-0 transition-transform duration-300 group-open:rotate-180"
              aria-hidden
            />
          </summary>
          <p className="text-muted-foreground px-6 pb-6 text-[0.9375rem]">{faq.answer}</p>
        </details>
      ))}
    </div>
  );
}

/** Closing call-to-action band shared by every public page. */
export function CtaBand({ t }: { t: Dictionary }) {
  return (
    <section className="container-page pb-20 sm:pb-24">
      <div className="surface-midnight reveal relative isolate overflow-hidden rounded-[2rem] px-6 py-14 text-center sm:px-12 sm:py-20">
        <div aria-hidden className="grid-paper absolute inset-0" />
        <span
          aria-hidden
          className="font-math absolute -top-8 -left-2 text-[11rem] leading-none text-white/[0.05] select-none"
        >
          ∫
        </span>
        <span
          aria-hidden
          className="font-math absolute -right-2 -bottom-16 text-[13rem] leading-none text-white/[0.05] select-none"
        >
          π
        </span>
        <h2 className="text-title relative mx-auto max-w-2xl font-extrabold text-balance">
          {t.cta.title}
        </h2>
        <p className="text-lead relative mx-auto mt-4 max-w-xl text-white/70">{t.cta.body}</p>
        <div className="relative mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg" variant="sky">
            <Link href="/register">
              {t.cta.primary}
              <ArrowRight aria-hidden />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outlineLight">
            <Link href="/contact">{t.cta.secondary}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
