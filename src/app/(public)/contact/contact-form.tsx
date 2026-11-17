"use client";

import { CircleCheck, Send } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { cn } from "@/lib/utils";

import { sendContactMessage, type ContactState } from "./actions";

const INITIAL: ContactState = { status: "idle" };

const inputClass =
  "bg-background border-input placeholder:text-muted-foreground/70 focus-visible:border-primary w-full rounded-xl border px-4 py-3 text-[0.9375rem] transition-colors aria-[invalid=true]:border-destructive";

export function ContactForm({ t }: { t: Dictionary["contact"] }) {
  const [state, formAction, pending] = useActionState(sendContactMessage, INITIAL);

  if (state.status === "success") {
    return (
      <div role="status" className="py-10 text-center">
        <CircleCheck className="text-success mx-auto size-12" aria-hidden />
        <p className="mt-4 text-lg font-bold">{t.success}</p>
      </div>
    );
  }

  const error = (field: "name" | "phone" | "email" | "message") => {
    const code = state.errors?.[field];
    return code ? t.errors[code] : undefined;
  };

  const fields = [
    { name: "name", label: t.name, type: "text", autoComplete: "name", required: true },
    { name: "phone", label: t.phoneField, type: "tel", autoComplete: "tel", required: false },
    { name: "email", label: t.emailField, type: "email", autoComplete: "email", required: false },
  ] as const;

  return (
    <form action={formAction} noValidate className="space-y-5">
      {state.formError && (
        <p
          role="alert"
          className="bg-destructive/10 text-destructive rounded-xl px-4 py-3 text-sm font-medium"
        >
          {t.errors[state.formError]}
        </p>
      )}

      {fields.map((field) => {
        const message = error(field.name);
        return (
          <div key={field.name}>
            <label htmlFor={`contact-${field.name}`} className="text-sm font-semibold">
              {field.label}
              {field.required && (
                <span aria-hidden className="text-destructive">
                  {" "}
                  *
                </span>
              )}
            </label>
            <input
              id={`contact-${field.name}`}
              name={field.name}
              type={field.type}
              autoComplete={field.autoComplete}
              required={field.required}
              defaultValue={state.values?.[field.name] ?? ""}
              aria-invalid={message ? true : undefined}
              aria-describedby={
                message
                  ? `contact-${field.name}-error`
                  : field.name === "email"
                    ? "contact-hint"
                    : undefined
              }
              className={cn(inputClass, "mt-1.5")}
            />
            {message && (
              <p id={`contact-${field.name}-error`} className="text-destructive mt-1.5 text-sm">
                {message}
              </p>
            )}
          </div>
        );
      })}
      <p id="contact-hint" className="text-muted-foreground -mt-2 text-xs">
        {t.contactHint}
      </p>

      <div>
        <label htmlFor="contact-message" className="text-sm font-semibold">
          {t.message}
          <span aria-hidden className="text-destructive">
            {" "}
            *
          </span>
        </label>
        <textarea
          id="contact-message"
          name="message"
          rows={5}
          required
          maxLength={4000}
          defaultValue={state.values?.message ?? ""}
          aria-invalid={error("message") ? true : undefined}
          aria-describedby={error("message") ? "contact-message-error" : undefined}
          className={cn(inputClass, "mt-1.5 resize-y")}
        />
        {error("message") && (
          <p id="contact-message-error" className="text-destructive mt-1.5 text-sm">
            {error("message")}
          </p>
        )}
      </div>

      {/* Honeypot: hidden from people and assistive technology; bots tend to fill it. */}
      <div aria-hidden className="absolute -left-[9999px] size-px overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">
        <Send aria-hidden />
        {pending ? t.sending : t.submit}
      </Button>
    </form>
  );
}
