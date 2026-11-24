"use client";

import {
  Award,
  Bell,
  BookOpen,
  BookOpenCheck,
  CalendarCheck,
  Circle,
  ClipboardList,
  Compass,
  FileText,
  Globe,
  LayoutDashboard,
  Mail,
  Megaphone,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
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
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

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
  "admin.notifications": Bell,
  "admin.feePlans": Receipt,
  "admin.staff": ShieldCheck,
  "admin.settings": Settings,
  "admin.audit": ScrollText,
};

export type PortalNavLink = { key: string; path: string; label: string };
export type PortalNavLabels = {
  /** Visible text of the phone menu button. */
  menu: string;
  /** Accessible name of the drawer's close button. */
  close: string;
  collapse: string;
  expand: string;
};

/** Only "collapsed" or "expanded" is stored: no personal data. */
const STORAGE_KEY = "skm-portal-nav";
const PREF_EVENT = "skm-portal-nav-change";

function subscribePref(onChange: () => void) {
  window.addEventListener(PREF_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(PREF_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "collapsed";
  } catch {
    return false;
  }
}

/**
 * Portal navigation.
 * - Large screens: a frosted navy sidebar, EXPANDED by default (icon + full label), with a
 *   visible toggle that collapses it to icons. Collapsed icons show a tooltip with the full name
 *   on hover and keyboard focus. The choice is remembered in localStorage.
 * - Phones: a labelled "Menu" button that opens a drawer with every label; it closes on
 *   selecting a route, on Escape, and on the close button; focus stays inside while open.
 * Labels arrive already translated from the server, so switching language needs no client
 * dictionary. The server always renders the expanded layout; a saved "collapsed" choice is
 * applied right after hydration, so the markup never mismatches.
 */
export function PortalNav({
  links,
  label,
  labels,
}: {
  links: PortalNavLink[];
  label: string;
  labels: PortalNavLabels;
}) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribePref, readCollapsed, () => false);
  // The drawer remembers the path it was opened on, so any route change closes it.
  const [drawerAt, setDrawerAt] = useState<string | null>(null);
  const drawer = drawerAt === pathname;
  const closeDrawer = useCallback(() => setDrawerAt(null), []);

  // The dashboard routes (/student, /admin) match only themselves; every other route also
  // matches its sub-pages. The longest matching path wins, so /admin/students beats /admin.
  const active = links
    .filter(
      (l) =>
        pathname === l.path || (l.path.split("/").length > 2 && pathname.startsWith(`${l.path}/`)),
    )
    .sort((x, y) => y.path.length - x.path.length)[0]?.key;

  const toggle = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, readCollapsed() ? "expanded" : "collapsed");
    } catch {
      // ignore: the preference is a convenience only
    }
    window.dispatchEvent(new Event(PREF_EVENT));
  };

  return (
    <>
      {/* ---------------------------------------------------------- phones */}
      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setDrawerAt(pathname)}
          aria-expanded={drawer}
          aria-controls="portal-drawer"
          className="bg-card hover:bg-secondary flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold"
        >
          <Menu className="size-5" aria-hidden />
          {labels.menu}
        </button>
        {drawer && (
          <Drawer id="portal-drawer" label={label} closeLabel={labels.close} onClose={closeDrawer}>
            <NavList links={links} active={active} showLabels onNavigate={closeDrawer} />
          </Drawer>
        )}
      </div>

      {/* ---------------------------------------------------------- large screens */}
      <DesktopNav
        links={links}
        label={label}
        labels={labels}
        active={active}
        collapsed={collapsed}
        onToggle={toggle}
      />
    </>
  );
}

function DesktopNav({
  links,
  label,
  labels,
  active,
  collapsed,
  onToggle,
}: {
  links: PortalNavLink[];
  label: string;
  labels: PortalNavLabels;
  active: string | undefined;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const [tip, setTip] = useState<{ text: string; top: number; left: number } | null>(null);
  const showTip = useCallback(
    (el: HTMLElement, text: string) => {
      if (!collapsed) return;
      const box = el.getBoundingClientRect();
      setTip({ text, top: box.top + box.height / 2, left: box.right + 12 });
    },
    [collapsed],
  );

  return (
    <div
      className={cn(
        "hidden lg:block lg:shrink-0 lg:transition-[width] lg:duration-300 lg:ease-out",
        collapsed ? "lg:w-[4.5rem]" : "lg:w-60",
      )}
    >
      <div className="relative flex max-h-[calc(100dvh-7rem)] flex-col gap-2 overflow-hidden rounded-[1.75rem] border border-white/10 bg-[#0b1b3f]/90 p-2 shadow-[0_20px_50px_-20px_rgb(11_27_63/0.7)] backdrop-blur-xl">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? labels.expand : labels.collapse}
          onMouseEnter={(e) =>
            showTip(e.currentTarget, collapsed ? labels.expand : labels.collapse)
          }
          onMouseLeave={() => setTip(null)}
          onFocus={(e) => showTip(e.currentTarget, collapsed ? labels.expand : labels.collapse)}
          onBlur={() => setTip(null)}
          className={cn(
            "focus-visible:ring-sky/70 flex min-h-10 items-center gap-2.5 rounded-2xl px-3 text-sm font-semibold text-white/80 transition-colors outline-none hover:bg-white/10 hover:text-white focus-visible:ring-2",
            collapsed && "justify-center px-0",
          )}
        >
          {collapsed ? (
            <PanelLeftOpen className="size-5 shrink-0" aria-hidden />
          ) : (
            <>
              <PanelLeftClose className="size-5 shrink-0" aria-hidden />
              <span className="min-w-0 text-left leading-snug">{labels.collapse}</span>
            </>
          )}
        </button>
        <div className="min-h-0 overflow-x-hidden overflow-y-auto overscroll-contain">
          <NavList
            links={links}
            active={active}
            label={label}
            showLabels={!collapsed}
            indicator
            onTip={showTip}
            onTipEnd={() => setTip(null)}
          />
        </div>
      </div>
      {tip && collapsed && (
        <span
          role="tooltip"
          style={{ top: tip.top, left: tip.left }}
          className="pointer-events-none fixed z-50 max-w-64 -translate-y-1/2 rounded-lg bg-[#0b1b3f] px-3 py-1.5 text-sm font-medium text-white shadow-lg ring-1 ring-white/15"
        >
          {tip.text}
        </span>
      )}
    </div>
  );
}

function NavList({
  links,
  active,
  label,
  showLabels,
  indicator = false,
  onNavigate,
  onTip,
  onTipEnd,
}: {
  links: PortalNavLink[];
  active: string | undefined;
  label?: string;
  showLabels: boolean;
  /** Draw the sliding selection indicator (desktop sidebar only). */
  indicator?: boolean;
  onNavigate?: () => void;
  onTip?: (el: HTMLElement, text: string) => void;
  onTipEnd?: () => void;
}) {
  const list = useRef<HTMLElement>(null);
  const [mark, setMark] = useState<{ top: number; height: number } | null>(null);

  // Slide the selection indicator to the current item whenever it, or the layout, changes.
  useLayoutEffect(() => {
    if (!indicator) return;
    const el = list.current?.querySelector<HTMLElement>("[aria-current='page']");
    setMark(el ? { top: el.offsetTop, height: el.offsetHeight } : null);
  }, [indicator, active, showLabels, links]);

  return (
    <nav
      ref={list}
      aria-label={label}
      className={cn("relative flex flex-col gap-1", !indicator && "p-1")}
    >
      {indicator && mark && (
        <span
          aria-hidden
          className="bg-sky/20 ring-sky/40 pointer-events-none absolute inset-x-0 top-0 rounded-2xl shadow-[0_0_22px_rgb(56_189_248/0.45)] ring-1 transition-[transform,height] duration-300 ease-out"
          style={{ transform: `translateY(${mark.top}px)`, height: mark.height }}
        />
      )}
      {links.map((link) => {
        const Icon = ICONS[link.key] ?? Circle;
        const current = link.key === active;
        return (
          <Link
            key={link.key}
            href={link.path}
            aria-current={current ? "page" : undefined}
            onClick={onNavigate}
            onMouseEnter={(e) => onTip?.(e.currentTarget, link.label)}
            onMouseLeave={onTipEnd}
            onFocus={(e) => onTip?.(e.currentTarget, link.label)}
            onBlur={onTipEnd}
            className={cn(
              "relative flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 text-sm leading-snug font-medium transition-colors outline-none focus-visible:ring-2",
              indicator
                ? "focus-visible:ring-sky/70 text-white/75 hover:bg-white/10 hover:text-white"
                : "focus-visible:ring-ring hover:bg-secondary",
              current && (indicator ? "text-white" : "bg-primary text-primary-foreground"),
              !showLabels && "justify-center px-0",
            )}
          >
            <Icon className="size-5 shrink-0" aria-hidden />
            <span className={cn("min-w-0", !showLabels && "sr-only")}>{link.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** A left-hand drawer: modal, labelled, closes on Escape, keeps Tab inside, restores focus. */
function Drawer({
  id,
  label,
  closeLabel,
  onClose,
  children,
}: {
  id: string;
  label: string;
  closeLabel: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const scrollLock = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("a, button")?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panel.current) return;
      const focusable = [...panel.current.querySelectorAll<HTMLElement>("a[href], button")];
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = scrollLock;
      previous?.focus();
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50">
      <div
        aria-hidden
        onClick={onClose}
        className="absolute inset-0 bg-[#020a24]/60 backdrop-blur-sm"
      />
      <div
        ref={panel}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="absolute inset-y-0 left-0 flex w-[min(20rem,88vw)] flex-col border-r border-white/10 bg-[#0b1b3f]/95 p-3 text-white shadow-2xl backdrop-blur-xl"
      >
        <div className="mb-2 flex items-center justify-between gap-2 px-1">
          <span className="text-sm font-bold">{label}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="focus-visible:ring-sky/70 grid size-11 place-items-center rounded-xl outline-none hover:bg-white/10 focus-visible:ring-2"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="[&_a[aria-current=page]]:bg-sky/20 [&_a[aria-current=page]]:ring-sky/40 min-h-0 flex-1 overflow-y-auto overscroll-contain text-white/85 [&_a]:text-white/85 [&_a:hover]:bg-white/10 [&_a[aria-current=page]]:text-white [&_a[aria-current=page]]:ring-1">
          {children}
        </div>
      </div>
    </div>
  );
}
