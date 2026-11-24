import type { Metadata } from "next";

import { ActionForm, Checkbox, Field, Select, SubmitButton } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Panel, StatusBadge } from "@/components/admin/ui";
import { getLocale } from "@/i18n/server";
import { CHANNEL_LABEL, KIND_LABEL, maskAddress, reasonLabel } from "@/lib/admin/notifications";
import { adminTr } from "@/lib/admin/tr";
import { requireAdmin } from "@/lib/auth/session";
import { DEFAULT_SETTINGS, type NotificationSettings } from "@/lib/notify/policy";
import { channelStatuses } from "@/lib/notify/providers";
import { createClient } from "@/lib/supabase/server";

import { resendFailedNotification, runWorkerNow, saveNotificationSettings } from "./actions";

export const metadata: Metadata = { title: "Notification settings" };

const STATE_LABEL = {
  not_configured: "NOT CONFIGURED",
  test: "TEST (nothing is really sent)",
  live: "LIVE",
  credentials_present_not_enabled: "Credentials found, live delivery not switched on",
} as const;

const PROVIDER_LABEL: Record<string, string> = {
  notifylk: "Notify.lk",
  whatsapp_cloud: "WhatsApp Business Cloud API",
  resend: "Resend",
  mock: "Test provider",
  none: "No provider",
};

type Problem = {
  id: string;
  kind: string;
  channel: string;
  to_address: string;
  status: string;
  attempts: number;
  skipped_reason: string | null;
  last_error: string | null;
  created_at: string;
};

export default async function NotificationSettingsPage() {
  await requireAdmin();
  const [tr, locale] = await Promise.all([adminTr(), getLocale()]);
  const db = await createClient();
  const [settingsRes, problemsRes, consentRes] = await Promise.all([
    db.from("notification_settings").select("*").maybeSingle(),
    db
      .from("notification_outbox")
      .select(
        "id, kind, channel, to_address, status, attempts, skipped_reason, last_error, created_at",
      )
      .in("status", ["failed", "unconfirmed", "expired"])
      .order("created_at", { ascending: false })
      .limit(30),
    db.from("guardian_notification_prefs").select("channel").eq("consented", true),
  ]);
  const s: NotificationSettings = {
    ...DEFAULT_SETTINGS,
    ...((settingsRes.data ?? {}) as Partial<NotificationSettings>),
  };
  const problems = (problemsRes.data ?? []) as Problem[];
  const consent: Record<string, number> = {};
  for (const c of (consentRes.data ?? []) as { channel: string }[]) {
    consent[c.channel] = (consent[c.channel] ?? 0) + 1;
  }
  const statuses = channelStatuses();
  const date = new Intl.DateTimeFormat(locale === "si" ? "si-LK" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Colombo",
  });
  const hhmm = (t: string) => t.slice(0, 5);

  return (
    <div className="space-y-6">
      <AdminHeader
        title="Notification settings"
        description="Choose which messages go to guardians, in which language and when. Provider passwords and keys are set on the server and are never shown here."
        back={{ href: "/admin/notifications", label: "Notifications" }}
      />

      <Panel title={tr("Provider status")}>
        <ul className="divide-y text-sm">
          {statuses.map((c) => (
            <li
              key={c.channel}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
            >
              <span className="font-semibold">{tr(CHANNEL_LABEL[c.channel] ?? c.channel)}</span>
              <span>
                {tr(PROVIDER_LABEL[c.provider] ?? c.provider)} ·{" "}
                <span
                  className={
                    c.state === "live"
                      ? "text-success font-semibold"
                      : c.state === "test"
                        ? "font-semibold text-amber-600"
                        : "text-destructive font-semibold"
                  }
                >
                  {tr(STATE_LABEL[c.state])}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground mt-3 text-xs">
          {tr(
            "Live delivery needs provider accounts and approved WhatsApp templates. Until then nothing is sent and messages are recorded as skipped.",
          )}
        </p>
        <p className="text-muted-foreground mt-2 text-sm">
          {tr("Guardians who agreed to receive messages")}:{" "}
          {(["sms", "whatsapp", "email"] as const)
            .map((c) => `${tr(CHANNEL_LABEL[c] ?? c)} ${consent[c] ?? 0}`)
            .join(" · ")}
        </p>
      </Panel>

      <Panel title={tr("What is sent")}>
        <ActionForm action={saveNotificationSettings}>
          <fieldset className="space-y-3">
            <legend className="text-sm font-bold">{tr("Channels")}</legend>
            <Checkbox name="sms_enabled" label="SMS" defaultChecked={s.sms_enabled} />
            <Checkbox
              name="whatsapp_enabled"
              label="WhatsApp"
              defaultChecked={s.whatsapp_enabled}
            />
            <Checkbox name="email_enabled" label="Email" defaultChecked={s.email_enabled} />
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="text-sm font-bold">
              {tr("Tell guardians when results are published for")}
            </legend>
            <Checkbox name="notify_daily" label="Daily papers" defaultChecked={s.notify_daily} />
            <Checkbox name="notify_weekly" label="Weekly papers" defaultChecked={s.notify_weekly} />
            <Checkbox
              name="notify_monthly"
              label="Monthly papers"
              defaultChecked={s.notify_monthly}
            />
            <Checkbox name="notify_term" label="Term papers" defaultChecked={s.notify_term} />
            <Checkbox
              name="notify_corrections"
              label="Marks corrections"
              hint="Sent only for students whose mark or status really changed."
              defaultChecked={s.notify_corrections}
            />
          </fieldset>
          <Select
            name="default_language"
            label="Message language"
            defaultValue={s.default_language}
            options={[
              { value: "si", label: "සිංහල (Sinhala)" },
              { value: "en", label: "English" },
            ]}
          />
          <fieldset className="space-y-3">
            <legend className="text-sm font-bold">{tr("Quiet hours (Sri Lanka time)")}</legend>
            <Checkbox
              name="quiet_hours_enabled"
              label="Do not send during quiet hours"
              hint="Marks messages wait until quiet hours end. Messages staff send by hand are not held back."
              defaultChecked={s.quiet_hours_enabled}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                name="quiet_start"
                label="From"
                type="time"
                defaultValue={hhmm(s.quiet_start)}
              />
              <Field name="quiet_end" label="Until" type="time" defaultValue={hhmm(s.quiet_end)} />
            </div>
          </fieldset>
          <SubmitButton>{tr("Save settings")}</SubmitButton>
        </ActionForm>
      </Panel>

      <Panel title={tr("Failed and unconfirmed messages")}>
        <div className="mb-4">
          <ActionForm action={runWorkerNow} compact>
            <SubmitButton variant="outline">{tr("Run the worker now")}</SubmitButton>
          </ActionForm>
        </div>
        {problems.length === 0 ? (
          <EmptyNote>No failed or unconfirmed messages.</EmptyNote>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-muted-foreground border-b text-xs">
                  <th className="py-2 pr-3">{tr("When")}</th>
                  <th className="py-2 pr-3">{tr("Message")}</th>
                  <th className="py-2 pr-3">{tr("Channel")}</th>
                  <th className="py-2 pr-3">{tr("To")}</th>
                  <th className="py-2 pr-3">{tr("Status")}</th>
                  <th className="py-2 pr-3">{tr("Note")}</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {problems.map((p) => (
                  <tr key={p.id} className="border-b align-top last:border-0">
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {date.format(new Date(p.created_at))}
                    </td>
                    <td className="py-2 pr-3">{tr(KIND_LABEL[p.kind] ?? p.kind)}</td>
                    <td className="py-2 pr-3">{tr(CHANNEL_LABEL[p.channel] ?? p.channel)}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{maskAddress(p.to_address)}</td>
                    <td className="py-2 pr-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="py-2 pr-3">
                      {reasonLabel(p.skipped_reason)
                        ? tr(reasonLabel(p.skipped_reason)!)
                        : (p.last_error ?? "—")}
                    </td>
                    <td className="py-2">
                      <ActionForm action={resendFailedNotification} compact>
                        <input type="hidden" name="id" value={p.id} />
                        <SubmitButton variant="outline" size="sm">
                          {tr("Resend")}
                        </SubmitButton>
                      </ActionForm>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-muted-foreground mt-3 text-xs">
          {tr(
            "Unconfirmed means the provider may or may not have delivered it. It is never retried automatically, so a guardian is not messaged twice; resend only if you are sure it did not arrive.",
          )}
        </p>
      </Panel>
    </div>
  );
}
