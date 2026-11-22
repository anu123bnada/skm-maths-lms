"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";

import { saveGuardianConsent, type ConsentState } from "../claim-actions";

type Copy = {
  title: string;
  lead: string;
  sms: string;
  whatsapp: string;
  email: string;
  save: string;
  saved: string;
  failed: string;
};

/** Records which channels the guardian agreed to. Nothing is sent on a channel without a tick. */
export function ConsentForm({
  studentId,
  guardianId,
  initial,
  copy,
}: {
  studentId: string;
  guardianId: string;
  initial: { sms: boolean; whatsapp: boolean; email: boolean };
  copy: Copy;
}) {
  const [state, action, pending] = useActionState<ConsentState, FormData>(saveGuardianConsent, {
    status: "idle",
  });
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="student_id" value={studentId} />
      <input type="hidden" name="guardian_id" value={guardianId} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-bold">{copy.title}</legend>
        <p className="text-muted-foreground text-xs">{copy.lead}</p>
        {(["sms", "whatsapp", "email"] as const).map((channel) => (
          <label key={channel} className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              name={channel}
              defaultChecked={initial[channel]}
              className="accent-primary size-4"
            />
            {copy[channel]}
          </label>
        ))}
      </fieldset>
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {copy.save}
      </Button>
      {state.status === "saved" && (
        <p role="status" className="text-success text-sm">
          {copy.saved}
        </p>
      )}
      {state.status === "error" && (
        <p role="alert" className="text-destructive text-sm">
          {copy.failed}
        </p>
      )}
    </form>
  );
}
