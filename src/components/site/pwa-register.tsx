"use client";

import { useEffect } from "react";

/**
 * Registers the minimal service worker (public/sw.js) in production only. Without it the site
 * is not installable as an app. The worker caches nothing private (see its header comment).
 */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Installability is a convenience; the site works normally without it.
    });
  }, []);
  return null;
}
