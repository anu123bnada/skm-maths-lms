"use client";

import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { useRef, useState } from "react";

import { prepareFileUpload, registerFileResource } from "@/app/admin/lessons/actions";
import { Button } from "@/components/ui/button";
import { IDLE, type FormState } from "@/lib/admin/form";
import { checkLessonFile, LESSON_BUCKET } from "@/lib/content/files";
import { createClient } from "@/lib/supabase/client";

const control =
  "bg-background border-input focus-visible:border-primary w-full rounded-xl border px-3.5 py-2.5 text-[0.9375rem]";

/**
 * Adds a PDF / worksheet to a lesson. The file goes from the browser straight to the private
 * `lesson-files` bucket through a one-time link the server created for a path it chose, then
 * the server checks the object and records it.
 */
export function FileUploadForm({ lessonId }: { lessonId: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, setState] = useState<FormState>(IDLE);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setState({ status: "error", message: "Choose a file to upload." });
      return;
    }
    const check = checkLessonFile(file);
    if (!check.ok) {
      setState({ status: "error", message: check.error });
      return;
    }

    setBusy(true);
    setState(IDLE);
    try {
      const ticket = await prepareFileUpload({
        lessonId,
        contentType: file.type,
        size: file.size,
      });
      if (!ticket.ok) {
        setState({ status: "error", message: ticket.error });
        return;
      }
      const upload = await createClient()
        .storage.from(LESSON_BUCKET)
        .uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: file.type });
      if (upload.error) {
        setState({ status: "error", message: "The upload failed. Please try again." });
        return;
      }

      const register = new FormData();
      register.set("lesson_id", lessonId);
      register.set("kind", String(data.get("kind") ?? "pdf"));
      register.set("title", String(data.get("title") ?? ""));
      register.set("sort_order", String(data.get("sort_order") ?? "0"));
      register.set("storage_path", ticket.path);
      const result = await registerFileResource(IDLE, register);
      setState(result);
      if (result.status === "success") form.reset();
    } catch {
      setState({ status: "error", message: "The upload failed. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="text-sm font-semibold sm:col-span-2">
          Title
          <input name="title" required maxLength={160} className={`${control} mt-1.5`} />
        </label>
        <label className="text-sm font-semibold">
          Type
          <select name="kind" defaultValue="pdf" className={`${control} mt-1.5`}>
            <option value="pdf">PDF / notes</option>
            <option value="worksheet">Worksheet</option>
          </select>
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="text-sm font-semibold sm:col-span-2">
          File (PDF or image, up to 50 MB)
          <input
            name="file"
            type="file"
            required
            accept="application/pdf,image/jpeg,image/png,image/webp"
            className={`${control} mt-1.5`}
          />
        </label>
        <label className="text-sm font-semibold">
          Order
          <input
            name="sort_order"
            type="number"
            inputMode="numeric"
            defaultValue="0"
            min={0}
            className={`${control} mt-1.5`}
          />
        </label>
      </div>
      {state.status !== "idle" && state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`flex items-start gap-2 text-sm font-medium ${state.status === "error" ? "text-destructive" : "text-success"}`}
        >
          {state.status === "error" ? (
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          ) : (
            <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          )}
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy && <LoaderCircle className="animate-spin" aria-hidden />}
        Upload file
      </Button>
    </form>
  );
}
