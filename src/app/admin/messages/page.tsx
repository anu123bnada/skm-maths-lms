import { adminTr } from "@/lib/admin/tr";
import { Mail, Phone } from "lucide-react";
import type { Metadata } from "next";

import { ActionForm, SubmitButton } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Panel, StatusBadge } from "@/components/admin/ui";
import { listMessages } from "@/lib/admin/data";

import { setMessageHandled } from "./actions";

export const metadata: Metadata = { title: "Messages" };

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Colombo",
});

export default async function MessagesPage() {
  const tr = await adminTr();
  const messages = await listMessages();
  const open = messages.filter((m) => !m.isHandled).length;

  return (
    <div>
      <AdminHeader
        title="Messages"
        description="From the website contact form. New messages are listed first. No notification is sent when one arrives, so check this page regularly."
      />

      <Panel title={`${open} new · ${messages.length} total`}>
        {messages.length === 0 ? (
          <EmptyNote>{tr("No messages yet.")}</EmptyNote>
        ) : (
          <ul className="space-y-3">
            {messages.map((msg) => (
              <li
                key={msg.id}
                className={
                  msg.isHandled
                    ? "rounded-xl border p-4 opacity-75"
                    : "border-primary/30 rounded-xl border p-4"
                }
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {msg.fullName} <StatusBadge status={msg.isHandled ? "handled" : "new"} />
                    </p>
                    <p className="text-muted-foreground mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      {msg.phone && (
                        <a
                          href={`tel:${msg.phone}`}
                          className="inline-flex items-center gap-1.5 hover:underline"
                        >
                          <Phone className="size-3.5" aria-hidden />
                          {msg.phone}
                        </a>
                      )}
                      {msg.email && (
                        <a
                          href={`mailto:${msg.email}`}
                          className="inline-flex items-center gap-1.5 break-all hover:underline"
                        >
                          <Mail className="size-3.5" aria-hidden />
                          {msg.email}
                        </a>
                      )}
                      <time dateTime={msg.createdAt}>
                        {dateFormat.format(new Date(msg.createdAt))}
                      </time>
                    </p>
                  </div>
                  <ActionForm action={setMessageHandled} compact>
                    <input type="hidden" name="id" value={msg.id} />
                    <input type="hidden" name="handled" value={msg.isHandled ? "false" : "true"} />
                    <SubmitButton size="sm" variant={msg.isHandled ? "ghost" : "outline"}>
                      {msg.isHandled ? "Mark as new" : "Mark handled"}
                    </SubmitButton>
                  </ActionForm>
                </div>
                <p className="mt-3 text-[0.9375rem] whitespace-pre-line">{msg.message}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
