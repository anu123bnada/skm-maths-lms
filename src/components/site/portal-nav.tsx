"use client";

import {
  Award,
  Bell,
  BookOpen,
  BookOpenCheck,
  CalendarCheck,
  ClipboardList,
  Compass,
  FileText,
  Globe,
  LayoutDashboard,
  Mail,
  Megaphone,
  PencilRuler,
  Receipt,
  School,
  ScrollText,
  Settings,
  ShieldCheck,
  User,
  Users,
  Video,
  Wallet,
  Circle,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

/** Icon per route key (src/lib/routes.ts). Unknown keys fall back to a dot. */
const ICONS: Record<string, LucideIcon> = {
  "student.dashboard": LayoutDashboard,
  "student.classes": BookOpen,
  "student.courses": Compass,
  "student.live": Video,
  "student.results": Award,
  "student.attendance": CalendarCheck,
  "student.payments": Wallet,
  "student.notices": Bell,
  "student.practice": PencilRuler,
  "student.profile": User,
  "admin.dashboard": LayoutDashboard,
  "admin.students": Users,
  "admin.classes": School,
  "admin.enrollments": ClipboardList,
  "admin.lessons": BookOpenCheck,
  "admin.live": Video,
  "admin.attendance": CalendarCheck,
  "admin.assessments": FileText,
  "admin.results": Award,
  "admin.payments": Wallet,
  "admin.announcements": Megaphone,
  "admin.practice": PencilRuler,
  "admin.content": Globe,
  "admin.messages": Mail,
  "admin.feePlans": Receipt,
  "admin.staff": ShieldCheck,
  "admin.settings": Settings,
  "admin.audit": ScrollText,
};

export type PortalNavLink = { key: string; path: string; label: string };

/**
 * Portal navigation: a sidebar on large screens, a scrolling row of pills on phones. The
 * current section is highlighted (and announced with aria-current). Labels arrive already
 * translated from the server, so the language switch needs no client-side dictionary.
 */
export function PortalNav({ links, label }: { links: PortalNavLink[]; label: string }) {
  const pathname = usePathname();

  // The dashboard routes (/student, /admin) match only themselves; every other route also
  // matches its sub-pages. The longest matching path wins, so /admin/students beats /admin.
  const active = links
    .filter(
      (l) =>
        pathname === l.path || (l.path.split("/").length > 2 && pathname.startsWith(`${l.path}/`)),
    )
    .sort((a, b) => b.path.length - a.path.length)[0]?.key;

  return (
    <nav
      aria-label={label}
      className="relative flex min-w-0 gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:items-center lg:gap-1 lg:overflow-visible lg:rounded-[1.75rem] lg:bg-[#0b1b3f] lg:p-2 lg:pb-2 lg:shadow-[0_20px_50px_-20px_rgb(11_27_63/0.7)]"
    >
      {links.map((link) => {
        const Icon = ICONS[link.key] ?? Circle;
        const current = link.key === active;
        return (
          <Link
            key={link.key}
            href={link.path}
            aria-current={current ? "page" : undefined}
            title={link.label}
            className={cn(
              "flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition-all lg:size-11 lg:min-h-0 lg:justify-center lg:gap-0 lg:rounded-2xl lg:p-0",
              current
                ? "bg-primary text-primary-foreground lg:bg-sky shadow-sm lg:text-[#0b1b3f] lg:shadow-[0_0_20px_rgb(56_189_248/0.55)]"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground lg:text-white/65 lg:hover:bg-white/12 lg:hover:text-white",
            )}
          >
            <Icon className="size-[1.125rem] shrink-0" aria-hidden />
            <span className="lg:sr-only">{link.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
