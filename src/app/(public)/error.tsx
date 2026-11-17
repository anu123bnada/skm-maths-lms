"use client";

import { RotateCw } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

/**
 * Error boundary for public pages. Client Components cannot read the locale
 * cookie through the server helpers, so the message is shown in both languages.
 */
export default function PublicError({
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
    <div className="surface-midnight grid min-h-[70dvh] place-items-center px-6 pt-24 text-center">
      <div role="alert">
        <h1 className="text-title font-extrabold">
          <span lang="si" className="block">
            දෝෂයක් ඇති විය
          </span>
          <span lang="en" className="mt-1 block text-xl font-semibold text-white/70">
            Something went wrong
          </span>
        </h1>
        <p className="mx-auto mt-4 max-w-md text-white/70">
          <span lang="si" className="block">
            මෙම පිටුව පූරණය කළ නොහැකි විය. කරුණාකර නැවත උත්සාහ කරන්න.
          </span>
          <span lang="en" className="block text-sm">
            This page could not be loaded. Please try again.
          </span>
        </p>
        <Button type="button" variant="sky" size="lg" className="mt-8" onClick={reset}>
          <RotateCw aria-hidden />
          <span lang="si">නැවත උත්සාහ කරන්න</span>
        </Button>
      </div>
    </div>
  );
}
