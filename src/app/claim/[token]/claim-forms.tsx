"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";

import { Button } from "@/components/ui/button";

import { activateClaim, sendClaimCode, verifyClaimCode, type ClaimFormState } from "./actions";

type Messages = {
  errors: Record<string, string>;
  mismatch: string;
  sendCode: string;
  codeSent: string;
  code: string;
  verify: string;
  email: string;
  password: string;
  passwordHint: string;
  confirmPassword: string;
  activate: string;
};

const initial: ClaimFormState = { status: "idle" };
const inputClass =
  "bg-background focus-visible:ring-ring mt-1.5 block min-h-11 w-full rounded-xl border px-3 text-base outline-none focus-visible:ring-2";

function Error({ state, m }: { state: ClaimFormState; m: Messages }) {
  if (state.status !== "error" || !state.error) return null;
  const text = state.error === "mismatch" ? m.mismatch : (m.errors[state.error] ?? m.errors.failed);
  return (
    <p
      role="alert"
      className="bg-destructive/10 text-destructive mt-3 rounded-xl px-4 py-3 text-sm font-medium"
    >
      {text}
    </p>
  );
}

export function SendCodeForm({ token, m }: { token: string; m: Messages }) {
  const [state, action, pending] = useActionState(sendClaimCode, initial);
  return (
    <form action={action}>
      <input type="hidden" name="token" value={token} />
      <Button type="submit" disabled={pending}>
        {m.sendCode}
      </Button>
      {state.status === "ok" && (
        <p role="status" className="mt-3 text-sm font-medium">
          {m.codeSent.replace("{phone}", state.maskedPhone ?? "")}
        </p>
      )}
      <Error state={state} m={m} />
    </form>
  );
}

export function VerifyCodeForm({ token, m }: { token: string; m: Messages }) {
  const [state, action, pending] = useActionState(verifyClaimCode, initial);
  const router = useRouter();
  // On success the page re-renders on the server with the next step.
  useEffect(() => {
    if (state.status === "ok") router.refresh();
  }, [state.status, router]);
  return (
    <form action={action}>
      <input type="hidden" name="token" value={token} />
      <label className="block text-sm font-semibold">
        {m.code}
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
        {m.verify}
      </Button>
      <Error state={state} m={m} />
    </form>
  );
}

export function ActivateForm({
  token,
  m,
  reset = false,
}: {
  token: string;
  m: Messages;
  reset?: boolean;
}) {
  const [state, action, pending] = useActionState(activateClaim, initial);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {reset && <input type="hidden" name="reset" value="1" />}
      {!reset && (
        <label className="block text-sm font-semibold">
          {m.email}
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            defaultValue={state.email ?? ""}
            className={inputClass}
          />
        </label>
      )}
      <label className="block text-sm font-semibold">
        {m.password}
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          className={inputClass}
        />
        <span className="text-muted-foreground mt-1 block text-xs font-normal">
          {m.passwordHint}
        </span>
      </label>
      <label className="block text-sm font-semibold">
        {m.confirmPassword}
        <input
          name="password_confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          className={inputClass}
        />
      </label>
      <Button type="submit" disabled={pending}>
        {m.activate}
      </Button>
      <Error state={state} m={m} />
    </form>
  );
}
