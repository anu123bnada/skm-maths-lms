"use client";

import { RotateCw, TriangleAlert } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { studentLms } from "@/i18n/modules/student-lms";

/**
 * Student pages throw instead of showing an empty list when data cannot be
 * read, so a failed query is never mistaken for "nothing here". This is a
 * client component and cannot read the language cookie on the server, so it
 * shows both languages.
 */
export default function StudentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const { si, en } = studentLms;
  return (
    <div
      role="alert"
      className="bg-card shadow-card mx-auto max-w-lg rounded-2xl border p-6 text-center sm:p-8"
    >
      <TriangleAlert className="text-warning mx-auto size-10" aria-hidden />
      <h1 lang="si" className="mt-4 text-xl font-bold">
        {si.state.errorTitle}
      </h1>
      <p lang="si" className="text-muted-foreground mt-2 text-sm">
        {si.state.errorBody}
      </p>
      <p lang="en" className="mt-4 font-semibold">
        {en.state.errorTitle}
      </p>
      <p lang="en" className="text-muted-foreground mt-1 text-sm">
        {en.state.errorBody}
      </p>
      <Button type="button" className="mt-6" onClick={reset}>
        <RotateCw aria-hidden />
        {si.state.retry} / {en.state.retry}
      </Button>
    </div>
  );
}
