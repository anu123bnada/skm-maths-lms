/**
 * Static site facts. Anything the client has not supplied is `null` and the UI
 * renders an explicit placeholder; nothing here is invented. At runtime the
 * contact and social values are overridden by public rows in `site_settings`
 * (see src/lib/public-data.ts).
 */
export const GRADE_LEVELS = [6, 7, 8, 9, 10, 11] as const;
export type GradeLevel = (typeof GRADE_LEVELS)[number];

export type ClassTrack = "theory" | "revision" | "paper";

export function isGradeLevel(value: number): value is GradeLevel {
  return (GRADE_LEVELS as readonly number[]).includes(value);
}

/**
 * Which kinds of class each grade is presented with.
 * TO CONFIRM with the teacher: this follows the project brief ("theory, revision
 * and paper classes where applicable") and assumes paper classes for the O/L
 * grades only. It is a presentation label, not a schedule.
 */
export const GRADE_TRACKS: Record<GradeLevel, readonly ClassTrack[]> = {
  6: ["theory", "revision"],
  7: ["theory", "revision"],
  8: ["theory", "revision"],
  9: ["theory", "revision"],
  10: ["theory", "revision", "paper"],
  11: ["theory", "revision", "paper"],
};

export const site = {
  name: "Supun Karunarathne Mathematics",
  grades: GRADE_LEVELS,
  teacher: {
    photoSrc: null as string | null, // PLACEHOLDER: teacher portrait not provided
    qualifications: [] as string[], // PLACEHOLDER: never invent credentials
  },
  logoSrc: null as string | null, // PLACEHOLDER: logo not provided; a wordmark is used
  contact: {
    phone: null as string | null, // PLACEHOLDER
    whatsapp: null as string | null, // PLACEHOLDER
    email: null as string | null, // PLACEHOLDER
    address: null as string | null, // PLACEHOLDER
  },
  social: {
    youtube: null as string | null, // PLACEHOLDER
    facebook: null as string | null, // PLACEHOLDER
  },
} as const;
