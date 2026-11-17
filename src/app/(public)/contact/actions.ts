"use server";

import { headers } from "next/headers";

import {
  createRateLimiter,
  validateContact,
  type ContactErrorCode,
  type ContactField,
} from "@/lib/contact";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";

export type ContactState = {
  status: "idle" | "success" | "error";
  /** Field-level problems, as dictionary keys. */
  errors?: Partial<Record<ContactField, ContactErrorCode>>;
  /** Form-level problem, as a dictionary key. */
  formError?: "rate" | "server";
  /** Echoed back so the form keeps what the visitor typed. */
  values?: Record<ContactField, string>;
};

// Three messages per ten minutes per address (see the limiter's limitation note).
const allow = createRateLimiter(3, 10 * 60 * 1000);

function value(formData: FormData, name: string): string {
  const entry = formData.get(name);
  return typeof entry === "string" ? entry.slice(0, 5000) : "";
}

export async function sendContactMessage(
  _previous: ContactState,
  formData: FormData,
): Promise<ContactState> {
  const values = {
    name: value(formData, "name"),
    phone: value(formData, "phone"),
    email: value(formData, "email"),
    message: value(formData, "message"),
  };

  // Honeypot: a field hidden from people. Bots that fill it get a fake success.
  if (value(formData, "website") !== "") {
    return { status: "success" };
  }

  const result = validateContact(values);
  if (!result.ok) {
    return { status: "error", errors: result.errors, values };
  }

  if (!isAdminClientConfigured()) {
    return { status: "error", formError: "server", values };
  }

  const headerList = await headers();
  const address = headerList.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!allow(address)) {
    return { status: "error", formError: "rate", values };
  }

  try {
    // contact_messages has no anonymous insert policy by design; the validated
    // row is written with the service role.
    const { error } = await createAdminClient().from("contact_messages").insert(result.data);
    if (error) throw error;
  } catch (error) {
    console.error("[contact] insert failed", error);
    return { status: "error", formError: "server", values };
  }

  return { status: "success" };
}
