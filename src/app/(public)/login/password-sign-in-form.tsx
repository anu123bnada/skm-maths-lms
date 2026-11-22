"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";

import { signInWithPassword, type PasswordSignInState } from "@/app/auth/password/actions";

export function PasswordSignInForm({
  next,
  copy,
}: {
  next: string;
  copy: {
    divider: string;
    email: string;
    password: string;
    submit: string;
    working: string;
    invalid: string;
    help: string;
  };
}) {
  const [state, action, pending] = useActionState<PasswordSignInState, FormData>(
    signInWithPassword,
    {
      status: "idle",
    },
  );
  const input =
    "bg-background focus-visible:ring-ring mt-1.5 block min-h-11 w-full rounded-xl border px-3 text-base outline-none focus-visible:ring-2";
  return (
    <form action={action} className="mt-6 space-y-4 border-t pt-6">
      <p className="text-muted-foreground text-center text-sm">{copy.divider}</p>
      <input type="hidden" name="next" value={next} />
      <label className="block text-sm font-semibold">
        {copy.email}
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          maxLength={254}
          className={input}
        />
      </label>
      <label className="block text-sm font-semibold">
        {copy.password}
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={200}
          className={input}
        />
      </label>
      {state.status === "error" && (
        <p
          role="alert"
          className="bg-destructive/10 text-destructive rounded-xl px-4 py-3 text-sm font-medium"
        >
          {copy.invalid}
        </p>
      )}
      <Button type="submit" variant="outline" className="w-full" disabled={pending}>
        {pending ? copy.working : copy.submit}
      </Button>
      <p className="text-muted-foreground text-xs">{copy.help}</p>
    </form>
  );
}
