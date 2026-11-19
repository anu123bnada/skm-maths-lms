import { Info, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";

import { PageHero, Section } from "@/components/site/section";
import { getI18n } from "@/i18n/server";
import { pageMetadata } from "@/lib/public-seo";
import { getSiteInfo } from "@/lib/public-data";
import { isAdminClientConfigured } from "@/lib/supabase/admin";

import { ContactForm } from "./contact-form";

export const metadata: Metadata = pageMetadata({
  title: "Contact",
  description: "Contact Supun Karunarathne Mathematics about classes and registration.",
  path: "/contact",
});

export default async function ContactPage() {
  const [{ t }, info] = await Promise.all([getI18n(), getSiteInfo()]);
  const { phone, whatsapp, email, address } = info.contact;

  const details = [
    {
      icon: Phone,
      label: t.contact.phone,
      value: phone,
      href: phone ? `tel:${phone.replace(/\s+/g, "")}` : null,
    },
    { icon: MessageCircle, label: t.contact.whatsapp, value: whatsapp, href: null },
    { icon: Mail, label: t.contact.email, value: email, href: email ? `mailto:${email}` : null },
    { icon: MapPin, label: t.contact.address, value: address, href: null },
  ];

  return (
    <>
      <PageHero eyebrow={t.contact.eyebrow} title={t.contact.title} lead={t.contact.lead} />
      <Section>
        <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <h2 className="text-xl font-bold">{t.contact.detailsTitle}</h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              {details.map((item) => (
                <li
                  key={item.label}
                  className="bg-card shadow-card reveal flex items-center gap-4 rounded-2xl border p-5"
                >
                  <span className="bg-secondary text-primary grid size-12 shrink-0 place-items-center rounded-2xl">
                    <item.icon className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-muted-foreground text-xs font-medium">{item.label}</p>
                    {item.value ? (
                      item.href ? (
                        <a href={item.href} className="font-semibold break-words hover:underline">
                          {item.value}
                        </a>
                      ) : (
                        <p className="font-semibold break-words">{item.value}</p>
                      )
                    ) : (
                      <p className="text-muted-foreground text-sm italic">
                        {t.contact.notProvided}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-card shadow-card reveal relative rounded-2xl border p-6 sm:p-8">
            <h2 className="text-xl font-bold">{t.contact.formTitle}</h2>
            <div className="mt-6">
              {isAdminClientConfigured() ? (
                <ContactForm t={t.contact} />
              ) : (
                <div role="status" className="bg-secondary flex gap-4 rounded-xl p-5">
                  <Info className="text-primary mt-0.5 size-5 shrink-0" aria-hidden />
                  <div>
                    <p className="font-semibold">{t.contact.unavailableTitle}</p>
                    <p className="text-muted-foreground mt-1 text-sm">
                      {t.contact.unavailableBody}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}
