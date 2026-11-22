"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";

import { sendGuardianReportLink, type ReportLinkState } from "../claim-actions";

type Copy = {
  send: string;
  note: string;
  failed: string;
  delivery: string;
  noMessaging: string;
};

/** Sends the guardian a private report link. The link is shown once and never stored. */
export function ReportPanel({ studentId, copy }: { studentId: string; copy: Copy }) {
  const [state, action, pending] = useActionState<ReportLinkState, FormData>(
    sendGuardianReportLink,
    { status: "idle" },
  );
  const skipped =
    state.status === "ok" && state.delivery.every((d) => d.status.startsWith("skipped"));
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="student_id" value={studentId} />
      <Button type="submit" variant="outline" disabled={pending}>
        {copy.send}
      </Button>
      {state.status === "error" && (
        <p role="alert" className="text-destructive text-sm">
          {copy.failed}
        </p>
      )}
      {state.status === "ok" && (
        <div role="status" className="bg-secondary space-y-2 rounded-xl p-4 text-sm">
          <input
            readOnly
            value={state.url}
            aria-label={copy.send}
            onFocus={(e) => e.currentTarget.select()}
            className="bg-background w-full rounded-lg border px-3 py-2 font-mono text-xs"
          />
          <p className="text-muted-foreground">{copy.note}</p>
          <p>
            {copy.delivery}: {state.delivery.map((d) => `${d.channel} (${d.status})`).join(", ")}
          </p>
          {skipped && <p className="text-muted-foreground">{copy.noMessaging}</p>}
        </div>
      )}
    </form>
  );
}
