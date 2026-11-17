import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { getI18n } from "@/i18n/server";
import { getRoute, type RouteKey } from "@/lib/routes";

/**
 * Honest stand-in for a screen that is routed and access-controlled but not
 * built. It says so to the user instead of faking data.
 */
export async function PlaceholderPage({ routeKey }: { routeKey: RouteKey }) {
  const { locale, t } = await getI18n();
  const route = getRoute(routeKey);

  return (
    <div className="mx-auto max-w-2xl py-10">
      <Badge variant="accent">{t.placeholder.badge}</Badge>
      <h1 className="text-title mt-4 font-bold">{route.label[locale]}</h1>
      <p className="text-muted-foreground text-lead mt-3">{t.placeholder.body}</p>
      {route.tables.length > 0 && (
        <Card className="mt-8">
          <p className="text-sm font-semibold">{t.placeholder.data}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {route.tables.map((table) => (
              <li key={table} lang="en" className="bg-muted rounded px-2 py-1 font-mono text-xs">
                {table}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
