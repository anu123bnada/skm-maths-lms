"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";

import { createClaimInvitation, type InvitationState } from "../claim-actions";

type Copy = {
  create: string;
  created: string;
  linkNote: string;
  delivery: string;
  noMessaging: string;
  failed: string;
  /** Set for a student who already has a login: the button creates a password reset link. */
  resetNote?: string;
};

/** Shown only for a student with no login yet. The link is displayed once and never stored. */
export function ClaimPanel({ studentId, copy }: { studentId: string; copy: Copy }) {
  const [state, action, pending] = useActionState<InvitationState, FormData>(
    createClaimInvitation,
    {
      status: "idle",
    },
  );
  const skipped =
    state.status === "ok" && state.delivery.every((d) => d.status.startsWith("skipped"));
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="student_id" value={studentId} />
      <Button type="submit" variant="outline" disabled={pending}>
        {copy.create}
      </Button>
      {copy.resetNote && <p className="text-muted-foreground text-xs">{copy.resetNote}</p>}
      {state.status === "error" && (
        <p role="alert" className="text-destructive text-sm">
          {copy.failed}
        </p>
      )}
      {state.status === "ok" && (
        <div role="status" className="bg-secondary space-y-2 rounded-xl p-4 text-sm">
          <p className="font-semibold">{copy.created}</p>
          <input
            readOnly
            value={state.link}
            aria-label={copy.created}
            onFocus={(e) => e.currentTarget.select()}
            className="bg-background w-full rounded-lg border px-3 py-2 font-mono text-xs"
          />
          <p className="text-muted-foreground">{copy.linkNote}</p>
          <p>
            {copy.delivery}: {state.delivery.map((d) => `${d.channel} (${d.status})`).join(", ")}
          </p>
          {skipped && <p className="text-muted-foreground">{copy.noMessaging}</p>}
        </div>
      )}
    </form>
  );
}
