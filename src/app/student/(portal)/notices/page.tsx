import { Pin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, SubmitButton } from "@/components/admin/form";
import { Panel } from "@/components/admin/ui";
import { EmptyState } from "@/components/student/parts";
import { formatDate } from "@/components/student/ui";
import { getI18n } from "@/i18n/server";
import { pick } from "@/lib/public-content";
import { listAnnouncements, listNotifications } from "@/lib/student/notices";
import { requireStudent } from "@/lib/student/session";
import { safeAppPath } from "@/lib/student/summary";
import { cn } from "@/lib/utils";

import { markAllNotificationsRead, markNotificationRead } from "./actions";

export const metadata: Metadata = { title: "Notices" };

export default async function NoticesPage() {
  const [{ profile }, { locale, t }] = await Promise.all([requireStudent(), getI18n()]);
  const n = t.studentLms.notices;
  const [announcements, notifications] = await Promise.all([
    listAnnouncements(),
    listNotifications(profile.id),
  ]);
  const unread = notifications.filter((x) => !x.readAt).length;

  return (
    <div>
      <h1 className="text-title font-extrabold">{n.title}</h1>
      <p className="text-muted-foreground mt-2">{n.lead}</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel title={n.announcements}>
          {announcements.length === 0 ? (
            <EmptyState>{n.noAnnouncements}</EmptyState>
          ) : (
            <ul className="space-y-4">
              {announcements.map((a) => {
                const title = pick(locale, a.title) || "—";
                const body = pick(locale, a.body);
                return (
                  <li
                    key={a.id}
                    className={cn("rounded-xl border p-4", a.isPinned && "border-primary/40")}
                  >
                    <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      {a.isPinned && (
                        <span className="text-primary inline-flex items-center gap-1 font-semibold">
                          <Pin className="size-3.5" aria-hidden />
                          {n.pinned}
                        </span>
                      )}
                      <span>{formatDate(a.publishedAt, locale)}</span>
                      <span>
                        {a.className ? pick(locale, a.className) : n.audience[a.audience]}
                      </span>
                    </div>
                    <h2 className="mt-1.5 font-bold break-words">{title}</h2>
                    {body && (
                      <p className="text-muted-foreground mt-2 text-sm break-words whitespace-pre-line">
                        {body}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title={n.notifications}>
          {notifications.length === 0 ? (
            <EmptyState>{n.noNotifications}</EmptyState>
          ) : (
            <>
              {unread > 0 && (
                <div className="mb-4">
                  <ActionForm action={markAllNotificationsRead} compact>
                    <SubmitButton variant="outline" size="sm">
                      {n.markAllRead} ({unread})
                    </SubmitButton>
                  </ActionForm>
                </div>
              )}
              <ul className="space-y-3">
                {notifications.map((item) => {
                  const href = safeAppPath(item.linkPath);
                  return (
                    <li
                      key={item.id}
                      className={cn(
                        "rounded-xl border p-4 text-sm",
                        !item.readAt && "bg-secondary/60 border-primary/30",
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {!item.readAt && (
                          <span className="bg-primary text-primary-foreground rounded-full px-2 py-0.5 text-xs font-semibold">
                            {n.unread}
                          </span>
                        )}
                        <span className="text-muted-foreground text-xs">
                          {formatDate(item.createdAt, locale)}
                        </span>
                      </div>
                      <p className="mt-1.5 font-semibold break-words">{item.title}</p>
                      {item.body && (
                        <p className="text-muted-foreground mt-1 break-words">{item.body}</p>
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        {href && (
                          <Link href={href} className="text-primary font-semibold hover:underline">
                            {n.view}
                          </Link>
                        )}
                        {!item.readAt && (
                          <ActionForm action={markNotificationRead} compact>
                            <input type="hidden" name="id" value={item.id} />
                            <SubmitButton variant="ghost" size="sm">
                              {n.markRead}
                            </SubmitButton>
                          </ActionForm>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
