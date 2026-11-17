/**
 * Validation for the public contact form. Pure, shared by the server action
 * and its tests. Limits mirror the CHECK constraints on `contact_messages`.
 */

export type ContactField = "name" | "phone" | "email" | "message";
export type ContactErrorCode = "name" | "contact" | "phone" | "email" | "message";

export type ContactData = {
  full_name: string;
  phone: string | null;
  email: string | null;
  message: string;
};

export type ContactValidation =
  | { ok: true; data: ContactData }
  | { ok: false; errors: Partial<Record<ContactField, ContactErrorCode>> };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE = /^\+?[0-9]{9,15}$/;

function field(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** "077 123 4567" / "077-1234567" -> "0771234567". */
export function normalisePhone(value: string): string {
  return value.replace(/[\s\-().]/g, "");
}

export function validateContact(input: {
  name: unknown;
  phone: unknown;
  email: unknown;
  message: unknown;
}): ContactValidation {
  const name = field(input.name);
  const phone = normalisePhone(field(input.phone));
  const email = field(input.email).toLowerCase();
  const message = field(input.message);
  const errors: Partial<Record<ContactField, ContactErrorCode>> = {};

  if (name.length < 1 || name.length > 120) errors.name = "name";
  if (phone && !PHONE.test(phone)) errors.phone = "phone";
  if (email && (!EMAIL.test(email) || email.length > 254)) errors.email = "email";
  if (!phone && !email) errors.phone = "contact";
  if (message.length < 10 || message.length > 4000) errors.message = "message";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: { full_name: name, phone: phone || null, email: email || null, message },
  };
}

/**
 * Fixed-window rate limiter held in memory.
 * LIMITATION: state is per server instance and is lost on restart, so on a
 * serverless or multi-instance deployment it only slows abuse down. Replace
 * with a shared store (or a CAPTCHA) before relying on it.
 */
export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return function allow(key: string, now: number = Date.now()): boolean {
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    }
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (entry.count >= limit) return false;
    entry.count += 1;
    return true;
  };
}
