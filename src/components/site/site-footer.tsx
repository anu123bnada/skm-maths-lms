import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";

import { BrandMark } from "@/components/site/brand-mark";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import type { SiteInfo } from "@/lib/public-data";
import { whatsappLink } from "@/lib/public-seo";
import { getRoute, navRoutes } from "@/lib/routes";
import { site } from "@/lib/site";

export function SiteFooter({ locale, t, info }: { locale: Locale; t: Dictionary; info: SiteInfo }) {
  const explore = [
    ...navRoutes("public"),
    getRoute("public.faq"),
    getRoute("public.gallery"),
    getRoute("public.register"),
  ];
  const legal = [getRoute("public.privacy"), getRoute("public.terms")];
  const { phone, whatsapp, email, address } = info.contact;
  const hasContact = Boolean(phone || whatsapp || email || address);
  const socials = [
    { label: "YouTube", href: info.social.youtube },
    { label: "Facebook", href: info.social.facebook },
  ].filter((item): item is { label: string; href: string } => Boolean(item.href));

  const whatsappHref = whatsappLink(whatsapp);

  const linkClass = "inline-block py-1.5 text-white/65 transition-colors hover:text-white";

  return (
    <footer className="bg-midnight-deep text-white">
      <div className="container-page grid gap-10 py-16 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <BrandMark name={t.brand.name} subject={t.brand.subject} tone="light" />
          <p className="mt-5 max-w-xs text-sm text-white/65">{t.footer.about}</p>
          {socials.length > 0 && (
            <div className="mt-6">
              <p className="text-xs font-semibold tracking-widest text-white/60 uppercase">
                {t.footer.social}
              </p>
              <ul className="mt-2 flex gap-4 text-sm">
                {socials.map((item) => (
                  <li key={item.label}>
                    <a href={item.href} target="_blank" rel="noreferrer" className={linkClass}>
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <nav aria-label={t.footer.explore}>
          <p className="text-xs font-semibold tracking-widest text-white/60 uppercase">
            {t.footer.explore}
          </p>
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-0 text-sm md:grid-cols-1">
            {explore.map((route) => (
              <li key={route.key}>
                <Link href={route.path} className={linkClass}>
                  {route.label[locale]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label={t.footer.legal}>
          <p className="text-xs font-semibold tracking-widest text-white/60 uppercase">
            {t.footer.legal}
          </p>
          <ul className="mt-4 text-sm">
            {legal.map((route) => (
              <li key={route.key}>
                <Link href={route.path} className={linkClass}>
                  {route.label[locale]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="text-xs font-semibold tracking-widest text-white/60 uppercase">
            {t.footer.contact}
          </p>
          {hasContact ? (
            <ul className="mt-4 space-y-3 text-sm text-white/75">
              {phone && (
                <li className="flex gap-3">
                  <Phone className="text-sky mt-0.5 size-4 shrink-0" aria-hidden />
                  <a href={`tel:${phone.replace(/\s+/g, "")}`} className="hover:text-white">
                    {phone}
                  </a>
                </li>
              )}
              {whatsapp && (
                <li className="flex gap-3">
                  <MessageCircle className="text-sky mt-0.5 size-4 shrink-0" aria-hidden />
                  {whatsappHref ? (
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-white"
                    >
                      {whatsapp}
                    </a>
                  ) : (
                    <span>{whatsapp}</span>
                  )}
                </li>
              )}
              {email && (
                <li className="flex gap-3">
                  <Mail className="text-sky mt-0.5 size-4 shrink-0" aria-hidden />
                  <a href={`mailto:${email}`} className="break-all hover:text-white">
                    {email}
                  </a>
                </li>
              )}
              {address && (
                <li className="flex gap-3">
                  <MapPin className="text-sky mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{address}</span>
                </li>
              )}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-white/65">{t.footer.contactPlaceholder}</p>
          )}
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="container-page py-5 text-xs text-white/60">
          © {new Date().getFullYear()} <span lang="en">{site.name}</span>. {t.footer.rights}
        </p>
      </div>
    </footer>
  );
}
