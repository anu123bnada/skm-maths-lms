"use client";

import { CircleCheck } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { recordProgress } from "@/app/student/(portal)/lessons/actions";

type Labels = { markComplete: string; completed: string; markedComplete: string; failed: string };

/** "Mark as complete" for a lesson. The server checks access again and never lowers progress. */
export function CompleteButton({
  lessonId,
  initiallyCompleted,
  labels,
}: {
  lessonId: string;
  initiallyCompleted: boolean;
  labels: Labels;
}) {
  const [done, setDone] = useState(initiallyCompleted);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();

  if (done) {
    return (
      <p
        className="text-success inline-flex items-center gap-2 text-sm font-semibold"
        role="status"
      >
        <CircleCheck className="size-4" aria-hidden />
        {message?.text ?? labels.completed}
      </p>
    );
  }

  return (
    <div>
      <Button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await recordProgress({ lessonId, percent: 100, complete: true });
            if (result.ok) {
              setDone(true);
              setMessage({ text: labels.markedComplete, error: false });
            } else {
              setMessage({ text: labels.failed, error: true });
            }
          })
        }
      >
        {labels.markComplete}
      </Button>
      {message?.error && (
        <p role="alert" className="text-destructive mt-2 text-sm">
          {message.text}
        </p>
      )}
    </div>
  );
}
