import type { Metadata } from "next";
import Link from "next/link";

import { AdminHeader, EmptyNote, Panel, StatusBadge } from "@/components/admin/ui";
import { CHANNEL_LABEL, KIND_LABEL, maskAddress, reasonLabel } from "@/lib/admin/notifications";
import { Button } from "@/components/ui/button";
import { adminTr } from "@/lib/admin/tr";
import { requireAdmin } from "@/lib/auth/session";
import { getLocale } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notifications" };

const PAGE = 100;
const dateFormat = (locale: string) =>
  new Intl.DateTimeFormat(locale === "si" ? "si-LK" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Colombo",
  });

type Row = {
  id: string;
  kind: string;
  channel: string;
  to_address: string;
  status: string;
  attempts: number;
  provider: string | null;
  skipped_reason: string | null;
  created_at: string;
  student_id: string | null;
};

export default async function NotificationsPage() {
  const tr = await adminTr();
  await requireAdmin();
  const dateFmt = dateFormat(await getLocale());
  const db = await createClient();
  const { data, error } = await db
    .from("notification_outbox")
    .select(
      "id, kind, channel, to_address, status, attempts, provider, skipped_reason, created_at, student_id",
    )
    .order("created_at", { ascending: false })
    .limit(PAGE);
  if (error) console.error("[admin] notification history failed", error.code);
  const rows = (data ?? []) as Row[];
  const consentRows = await db
    .from("guardian_notification_prefs")
    .select("channel")
    .eq("consented", true);
  const consent: Record<string, number> = {};
  for (const c of (consentRows.data ?? []) as { channel: string }[]) {
    consent[c.channel] = (consent[c.channel] ?? 0) + 1;
  }
  // Mock mode exists only on staging; with no provider configured nothing is ever reported as sent.
  const providerState =
    process.env.NOTIFY_MODE !== "mock"
      ? "No message provider is set up yet. Messages are recorded as skipped and nothing is sent."
      : "Test mode: messages go to a test provider only. Do not use with real phone numbers.";
  const counts = rows.reduce<Record<string, number>>((acc, r) => {
    acc[r.status] = (acc[r.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div>
      <AdminHeader
        title="Notifications"
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/notifications/settings">{tr("Notification settings")}</Link>
          </Button>
        }
        description="A read-only record of messages to guardians and students: what was queued, sent or skipped. Phone numbers and emails are partly hidden, and message text, links, codes and marks are never stored here."
      />
      <Panel title={tr("Delivery status")}>
        <p className="text-sm">{tr(providerState)}</p>
        <p className="text-muted-foreground mt-2 text-sm">
          {tr("Guardians who agreed to receive messages")}:{" "}
          {(["sms", "whatsapp", "email"] as const)
            .map((c) => `${tr(CHANNEL_LABEL[c] ?? c)} ${consent[c] ?? 0}`)
            .join(" · ")}
        </p>
      </Panel>
      <Panel>
        {error ? (
          <EmptyNote>The notification history could not be loaded. Try again shortly.</EmptyNote>
        ) : rows.length === 0 ? (
          <EmptyNote>No messages have been recorded yet.</EmptyNote>
        ) : (
          <div className="space-y-4">
            <p className="text-muted-foreground text-sm">
              {tr("Latest")} {rows.length} ·{" "}
              {Object.entries(counts)
                .map(([status, n]) => `${tr(status)} ${n}`)
                .join(" · ")}
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-muted-foreground border-b text-xs">
                    <th className="py-2 pr-3">{tr("When")}</th>
                    <th className="py-2 pr-3">{tr("Message")}</th>
                    <th className="py-2 pr-3">{tr("Channel")}</th>
                    <th className="py-2 pr-3">{tr("To")}</th>
                    <th className="py-2 pr-3">{tr("Status")}</th>
                    <th className="py-2">{tr("Note")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const reason = reasonLabel(r.skipped_reason);
                    return (
                      <tr key={r.id} className="border-b align-top last:border-0">
                        <td className="py-2 pr-3 whitespace-nowrap">
                          {dateFmt.format(new Date(r.created_at))}
                        </td>
                        <td className="py-2 pr-3">{tr(KIND_LABEL[r.kind] ?? r.kind)}</td>
                        <td className="py-2 pr-3">{tr(CHANNEL_LABEL[r.channel] ?? r.channel)}</td>
                        <td className="py-2 pr-3 whitespace-nowrap">{maskAddress(r.to_address)}</td>
                        <td className="py-2 pr-3">
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="py-2">{reason ? tr(reason) : (r.provider ?? "—")}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
