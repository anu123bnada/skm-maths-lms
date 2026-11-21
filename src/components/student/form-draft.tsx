"use client";

import { useEffect, useRef } from "react";

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const isControl = (el: unknown): el is Control =>
  el instanceof HTMLInputElement ||
  el instanceof HTMLSelectElement ||
  el instanceof HTMLTextAreaElement;

function setValue(el: Control, value: string) {
  // React tracks the value through the native setter; assigning .value directly is ignored.
  const proto = Object.getPrototypeOf(el) as object;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

/**
 * Keeps what a person has typed into a long form across a page refresh, so a refresh or an
 * accidental reload does not throw away their progress. Rendered INSIDE the <form>.
 *
 * - Only the named text fields and selects are saved; consent checkboxes never are (consent
 *   must be given again, deliberately).
 * - Stored in sessionStorage: it survives a refresh but is gone when the tab or browser is
 *   closed, so a shared family computer does not keep a child's phone number.
 * - A field is restored only if it is still empty, so server-provided values always win.
 */
export function FormDraft({ storageKey, fields }: { storageKey: string; fields: string[] }) {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const form = marker.current?.closest("form");
    if (!form) return;

    try {
      const saved = JSON.parse(window.sessionStorage.getItem(storageKey) ?? "{}") as Record<
        string,
        unknown
      >;
      for (const name of fields) {
        const el = form.elements.namedItem(name);
        const value = saved[name];
        if (isControl(el) && el.value === "" && typeof value === "string" && value !== "") {
          setValue(el, value);
        }
      }
    } catch {
      // Storage can be blocked or hold invalid JSON; the form simply starts empty.
    }

    const save = () => {
      try {
        const draft: Record<string, string> = {};
        for (const name of fields) {
          const el = form.elements.namedItem(name);
          if (isControl(el) && el.value !== "") draft[name] = el.value;
        }
        window.sessionStorage.setItem(storageKey, JSON.stringify(draft));
      } catch {
        // ignore: saving a draft is a convenience, never a requirement
      }
    };
    form.addEventListener("input", save);
    form.addEventListener("change", save);
    return () => {
      form.removeEventListener("input", save);
      form.removeEventListener("change", save);
    };
  }, [storageKey, fields]);

  return <span ref={marker} hidden />;
}

/** Removes a saved draft once the form has been completed. */
export function ClearFormDraft({ storageKey }: { storageKey: string }) {
  useEffect(() => {
    try {
      window.sessionStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  }, [storageKey]);
  return null;
}
