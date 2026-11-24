"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";

import { Button } from "@/components/ui/button";

import { sendReportCode, verifyReportCodeAction, type ReportFormState } from "./actions";

type Copy = {
  errors: Record<string, string>;
  sendCode: string;
  codeSent: string;
  code: string;
  verify: string;
};

const initial: ReportFormState = { status: "idle" };
const inputClass =
  "bg-background focus-visible:ring-ring mt-1.5 block min-h-11 w-full rounded-xl border px-3 text-base outline-none focus-visible:ring-2";

function Problem({ state, copy }: { state: ReportFormState; copy: Copy }) {
  if (state.status !== "error" || !state.error) return null;
  return (
    <p
      role="alert"
      className="bg-destructive/10 text-destructive mt-3 rounded-xl px-4 py-3 text-sm font-medium"
    >
      {copy.errors[state.error] ?? copy.errors.failed}
    </p>
  );
}

export function SendReportCode({ token, copy }: { token: string; copy: Copy }) {
  const [state, action, pending] = useActionState(sendReportCode, initial);
  return (
    <form action={action}>
      <input type="hidden" name="token" value={token} />
      <Button type="submit" disabled={pending}>
        {copy.sendCode}
      </Button>
      {state.status === "ok" && (
        <p role="status" className="mt-3 text-sm font-medium">
          {copy.codeSent.replace("{phone}", state.maskedPhone ?? "")}
        </p>
      )}
      <Problem state={state} copy={copy} />
    </form>
  );
}

export function VerifyReportCode({ token, copy }: { token: string; copy: Copy }) {
  const [state, action, pending] = useActionState(verifyReportCodeAction, initial);
  const router = useRouter();
  useEffect(() => {
    if (state.status === "ok") router.refresh();
  }, [state.status, router]);
  return (
    <form action={action}>
      <input type="hidden" name="token" value={token} />
      <label className="block text-sm font-semibold">
        {copy.code}
        <input
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          className={inputClass}
        />
      </label>
      <Button type="submit" className="mt-3" disabled={pending}>
        {copy.verify}
      </Button>
      <Problem state={state} copy={copy} />
    </form>
  );
}
