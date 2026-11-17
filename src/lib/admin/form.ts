/**
 * Shared plumbing for admin forms: the state a server action returns, a reader
 * that validates raw form values and collects field errors, and a mapper from
 * Postgres errors to messages staff can act on. Pure, so it is unit tested.
 */

export type FormState = {
  status: "idle" | "success" | "error";
  /** Form-level message. */
  message?: string;
  /** Field name -> problem. */
  errors?: Record<string, string>;
  /** Echoed back on error so the form keeps what was typed (React resets forms after an action). */
  values?: Record<string, string>;
};

export const IDLE: FormState = { status: "idle" };

export type Parsed<T> = { ok: true; data: T } | { ok: false; errors: Record<string, string> };

export type RawValues = Record<string, string | undefined>;

/** String entries of a FormData, minus Next.js's internal `$ACTION` fields. */
export function formValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$ACTION")) {
      values[key] = value.slice(0, 20_000);
    }
  }
  return values;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE = /^\+?[0-9]{9,15}$/;
const MONEY = /^\d{1,8}(\.\d{1,2})?$/;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export function isValidDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** "08:30" / "08:30:00" -> "08:30". */
export function normaliseTime(value: string): string | null {
  const match = TIME.exec(value.trim());
  return match ? `${match[1]}:${match[2]}` : null;
}

export function reader(values: RawValues) {
  const errors: Record<string, string> = {};
  const raw = (name: string) => (values[name] ?? "").trim();
  const fail = (name: string, message: string) => {
    errors[name] ??= message;
  };

  return {
    errors,
    fail,
    raw,

    text(name: string, opts: { required?: boolean; max?: number; min?: number } = {}) {
      const value = raw(name);
      if (!value) {
        if (opts.required) fail(name, "Required.");
        return null;
      }
      if (opts.max !== undefined && value.length > opts.max) {
        fail(name, `Use at most ${opts.max} characters.`);
        return null;
      }
      if (opts.min !== undefined && value.length < opts.min) {
        fail(name, `Use at least ${opts.min} characters.`);
        return null;
      }
      return value;
    },

    int(name: string, opts: { required?: boolean; min?: number; max?: number } = {}) {
      const value = raw(name);
      if (!value) {
        if (opts.required) fail(name, "Required.");
        return null;
      }
      if (!/^-?\d{1,9}$/.test(value)) {
        fail(name, "Enter a whole number.");
        return null;
      }
      const number = Number(value);
      if (opts.min !== undefined && number < opts.min) {
        fail(name, `Must be ${opts.min} or more.`);
        return null;
      }
      if (opts.max !== undefined && number > opts.max) {
        fail(name, `Must be ${opts.max} or less.`);
        return null;
      }
      return number;
    },

    /** Rupees. Accepts "2,500" and "2500.50". */
    money(name: string, opts: { required?: boolean } = {}) {
      const value = raw(name).replace(/,/g, "");
      if (!value) {
        if (opts.required) fail(name, "Required.");
        return null;
      }
      if (!MONEY.test(value)) {
        fail(name, "Enter an amount in rupees, e.g. 2500.");
        return null;
      }
      return Number(value);
    },

    bool(name: string) {
      const value = raw(name);
      return value === "on" || value === "true";
    },

    oneOf<T extends string>(
      name: string,
      options: readonly T[],
      opts: { required?: boolean } = {},
    ) {
      const value = raw(name);
      if (!value) {
        if (opts.required) fail(name, "Choose an option.");
        return null;
      }
      if (!(options as readonly string[]).includes(value)) {
        fail(name, "Choose one of the listed options.");
        return null;
      }
      return value as T;
    },

    uuid(name: string, opts: { required?: boolean } = {}) {
      const value = raw(name);
      if (!value) {
        if (opts.required) fail(name, "Choose an option.");
        return null;
      }
      if (!UUID.test(value)) {
        fail(name, "Choose one of the listed options.");
        return null;
      }
      return value;
    },

    time(name: string, opts: { required?: boolean } = {}) {
      const value = raw(name);
      if (!value) {
        if (opts.required) fail(name, "Required.");
        return null;
      }
      const time = normaliseTime(value);
      if (!time) fail(name, "Enter a time such as 16:30.");
      return time;
    },

    date(name: string, opts: { required?: boolean } = {}) {
      const value = raw(name);
      if (!value) {
        if (opts.required) fail(name, "Required.");
        return null;
      }
      if (!isValidDate(value)) {
        fail(name, "Enter a valid date.");
        return null;
      }
      return value;
    },

    httpsUrl(name: string, opts: { required?: boolean } = {}) {
      const value = raw(name);
      if (!value) {
        if (opts.required) fail(name, "Required.");
        return null;
      }
      try {
        const url = new URL(value);
        if (url.protocol !== "https:") throw new Error("not https");
        return url.toString();
      } catch {
        fail(name, "Enter a full link starting with https://");
        return null;
      }
    },

    email(name: string) {
      const value = raw(name).toLowerCase();
      if (!value) return null;
      if (!EMAIL.test(value) || value.length > 254) {
        fail(name, "Enter a valid email address.");
        return null;
      }
      return value;
    },

    /** Sri Lankan or international number; spaces, dashes and brackets are removed. */
    phone(name: string) {
      const value = raw(name).replace(/[\s\-().]/g, "");
      if (!value) return null;
      if (!PHONE.test(value)) {
        fail(name, "Enter a phone number such as 0771234567 or +94771234567.");
        return null;
      }
      return value;
    },

    done<T>(data: T): Parsed<T> {
      return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, data };
    },
  };
}

export type DbError = { code?: string; message?: string } | null | undefined;

/** Turns a Postgres / PostgREST error into a message staff can act on. */
export function mapDbError(error: DbError): string {
  switch (error?.code) {
    case "23505":
      return "Something with the same unique value already exists (for a class, use a different URL slug).";
    case "23503":
      return "This is still used by other records (for example enrolments or invoices), so it cannot be removed. Archive or deactivate it instead.";
    case "23514":
      return "One of the values is not allowed. For example, a testimonial cannot be published without recorded consent, and a physical class needs a venue.";
    case "42501":
    case "PGRST301":
      return "You do not have permission to make this change.";
    default:
      return "The change could not be saved. Please try again.";
  }
}

/** "Grade 10 Online (2027)" -> "grade-10-online-2027". */
export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
