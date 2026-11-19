"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type HeaderLink = { href: string; label: string };

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Sticky public navigation. On a dark translucent band over the page hero, solid once the
 * page scrolls. Every public page opens with a midnight hero band, so the
 * header always sits on a dark surface and uses light text.
 *
 * `brand` and `localeSwitcher` are Server Components passed in as slots.
 */
export function SiteHeader({
  links,
  cta,
  labels,
  brand,
  localeSwitcher,
}: {
  links: HeaderLink[];
  cta: HeaderLink;
  labels: { menu: string; close: string; main: string };
  brand: ReactNode;
  localeSwitcher: ReactNode;
}) {
  const pathname = usePathname();
  const menuId = useId();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const solid = scrolled || open;

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,box-shadow] duration-300",
        // Always on the dark surface, so the light text stays readable on any page, including
        // one without a dark hero band. Once scrolled it also gains a border, shadow and blur.
        "bg-midnight-deep/90",
        solid
          ? "border-b border-white/10 shadow-[0_10px_40px_-20px_rgb(0_0_0/0.8)] backdrop-blur-md"
          : "border-b border-transparent",
      )}
    >
      <div className="container-page flex h-[4.5rem] items-center justify-between gap-4">
        {brand}

        <nav aria-label={labels.main} className="hidden items-center gap-1 xl:flex">
          {links.map((link) => {
            const active = isActive(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative rounded-full px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                  active ? "text-white" : "text-white/65 hover:text-white",
                )}
              >
                {link.label}
                <span
                  aria-hidden
                  className={cn(
                    "bg-sky absolute inset-x-3.5 -bottom-0.5 h-0.5 origin-left rounded-full transition-transform duration-300",
                    active ? "scale-x-100" : "scale-x-0",
                  )}
                />
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <div className="hidden sm:block">{localeSwitcher}</div>
          <Button asChild size="sm" variant="sky" className="hidden sm:inline-flex">
            <Link href={cta.href}>{cta.label}</Link>
          </Button>
          <button
            type="button"
            className="grid size-11 place-items-center rounded-full border border-white/20 text-white xl:hidden"
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={open ? labels.close : labels.menu}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </button>
        </div>
      </div>

      {/* Mobile and tablet menu */}
      <div
        id={menuId}
        hidden={!open}
        className="max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-t border-white/10 xl:hidden"
      >
        <nav aria-label={labels.main} className="container-page flex flex-col gap-1 py-4">
          {links.map((link) => {
            const active = isActive(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={cn(
                  "rounded-xl px-4 py-3 text-base font-medium",
                  active ? "bg-white/10 text-white" : "text-white/75 hover:bg-white/5",
                )}
              >
                {link.label}
              </Link>
            );
          })}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
            {localeSwitcher}
            <Button asChild variant="sky" onClick={() => setOpen(false)}>
              <Link href={cta.href}>{cta.label}</Link>
            </Button>
          </div>
        </nav>
      </div>
    </header>
  );
}
