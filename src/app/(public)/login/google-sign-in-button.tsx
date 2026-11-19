"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

export function GoogleSignInButton({
  next,
  label,
  workingLabel,
  errorLabel,
}: {
  next: string;
  label: string;
  workingLabel: string;
  errorLabel: string;
}) {
  const [state, setState] = useState<"idle" | "working" | "error">("idle");

  async function signIn() {
    setState("working");
    const callback = new URL("/auth/callback", window.location.origin);
    if (next) callback.searchParams.set("next", next);

    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: callback.toString(),
        // Always show Google's account chooser. Without it Google silently reuses the account
        // already signed in to the browser, so a second account (a sibling on a shared family
        // computer, or a separate admin account) can never be chosen.
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) setState("error");
  }

  return (
    <>
      <Button
        type="button"
        size="lg"
        className="w-full"
        onClick={signIn}
        disabled={state === "working"}
      >
        {state === "working" ? workingLabel : label}
      </Button>
      {state === "error" && (
        <p role="alert" className="text-destructive mt-3 text-sm">
          {errorLabel}
        </p>
      )}
    </>
  );
}
