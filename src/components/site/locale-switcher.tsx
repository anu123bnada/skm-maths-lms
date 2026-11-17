import { setLocale } from "@/i18n/actions";
import { LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";

/** Works without JavaScript: each language is a form button posting to a Server Action. */
export function LocaleSwitcher({
  current,
  tone = "dark",
}: {
  current: Locale;
  /** "light" = for the midnight surface. */
  tone?: "light" | "dark";
}) {
  return (
    <form
      action={setLocale}
      className={cn(
        "flex shrink-0 items-center rounded-full border p-0.5 text-xs",
        tone === "light" ? "border-white/20 bg-white/5" : "bg-card",
      )}
    >
      {LOCALES.map((locale) => {
        const active = locale === current;
        return (
          <button
            key={locale}
            type="submit"
            name="locale"
            value={locale}
            lang={locale}
            aria-pressed={active}
            className={cn(
              "rounded-full px-2.5 py-1 font-semibold whitespace-nowrap transition-colors",
              tone === "light"
                ? active
                  ? "text-midnight bg-white"
                  : "text-white/70 hover:text-white"
                : active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
            )}
          >
            {LOCALE_NAMES[locale]}
          </button>
        );
      })}
    </form>
  );
}
