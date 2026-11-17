"use client";

import { RotateCw, TriangleAlert } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

/** Admin screens throw instead of showing an empty list when data cannot be loaded. */
export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div
      role="alert"
      className="bg-card shadow-card mx-auto max-w-lg rounded-2xl border p-8 text-center"
    >
      <TriangleAlert className="text-warning mx-auto size-10" aria-hidden />
      <h1 className="mt-4 text-xl font-bold">This page could not be loaded</h1>
      <p className="text-muted-foreground mt-2 text-sm">
        The data could not be read from the database. Nothing has been changed. Try again, and if it
        keeps happening, check that the Supabase project is reachable.
      </p>
      <Button type="button" className="mt-6" onClick={reset}>
        <RotateCw aria-hidden />
        Try again
      </Button>
    </div>
  );
}
