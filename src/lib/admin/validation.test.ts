import { describe, expect, it } from "vitest";

import { parseHighlights, parseResources } from "@/lib/public-content";

import { formValues, isValidDate, mapDbError, normaliseTime, slugify } from "./form";
import {
  highlightToStored,
  parseClass,
  parseFaq,
  parseFeePlan,
  parseGalleryItem,
  parseHighlight,
  parseResource,
  parseSchedule,
  parseSiteInfo,
  parseTestimonial,
  parseVenue,
  removeAt,
  resourceToStored,
  validateImage,
} from "./validation";

const ID = "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b";
const ID2 = "7a1c9e3b-5d2f-4a8c-9e1b-3f5a7c9e1b2d";

function errorsOf<T>(
  result: { ok: true; data: T } | { ok: false; errors: Record<string, string> },
) {
  return result.ok ? {} : result.errors;
}

describe("form helpers", () => {
  it("drops Next.js internal fields and non-string entries", () => {
    const fd = new FormData();
    fd.set("title", "Algebra");
    fd.set("$ACTION_ID_abc", "x");
    fd.set("image", new Blob(["x"]), "a.png");
    expect(formValues(fd)).toEqual({ title: "Algebra" });
  });

  it("validates dates and times strictly", () => {
    expect(isValidDate("2027-02-28")).toBe(true);
    expect(isValidDate("2027-02-30")).toBe(false);
    expect(isValidDate("28/02/2027")).toBe(false);
    expect(normaliseTime("08:30:00")).toBe("08:30");
    expect(normaliseTime("24:00")).toBeNull();
    expect(normaliseTime("8.30")).toBeNull();
  });

  it("maps database errors to actionable messages", () => {
    expect(mapDbError({ code: "23505" })).toMatch(/already exists/);
    expect(mapDbError({ code: "23503" })).toMatch(/still used/);
    expect(mapDbError({ code: "23514" })).toMatch(/not allowed/);
    expect(mapDbError({ code: "42501" })).toMatch(/permission/);
    expect(mapDbError(null)).toMatch(/could not be saved/);
  });

  it("slugifies titles", () => {
    expect(slugify("Grade 10 Online (2027)")).toBe("grade-10-online-2027");
    expect(slugify("  --  ")).toBe("");
  });
});

describe("parseClass", () => {
  const valid = {
    academic_year_id: ID,
    grade_id: ID2,
    venue_id: ID,
    slug: "grade-10-physical",
    title_en: "Grade 10",
    title_si: "10 ශ්‍රේණිය",
    mode: "physical",
    medium: "si",
    capacity: "40",
    status: "draft",
  };

  it("accepts a complete physical class", () => {
    const result = parseClass(valid);
    expect(result.ok && result.data).toMatchObject({
      slug: "grade-10-physical",
      capacity: 40,
      description_en: null,
    });
  });

  it("requires a venue unless the class is online", () => {
    expect(errorsOf(parseClass({ ...valid, venue_id: "" }))).toHaveProperty("venue_id");
    expect(parseClass({ ...valid, venue_id: "", mode: "online" }).ok).toBe(true);
  });

  it("rejects bad slugs, unknown options and forged ids", () => {
    const errors = errorsOf(
      parseClass({
        ...valid,
        slug: "Grade 10!",
        mode: "rocket",
        grade_id: "1 or 1=1",
        status: "live",
      }),
    );
    expect(Object.keys(errors).sort()).toEqual(["grade_id", "mode", "slug", "status"]);
  });

  it("requires both titles", () => {
    expect(
      Object.keys(errorsOf(parseClass({ ...valid, title_en: " ", title_si: "" }))).sort(),
    ).toEqual(["title_en", "title_si"]);
  });
});

describe("parseSchedule", () => {
  it("accepts a session and normalises times", () => {
    const result = parseSchedule({
      class_id: ID,
      day_of_week: "6",
      starts_at: "14:00:00",
      ends_at: "16:00",
    });
    expect(result.ok && result.data).toMatchObject({
      day_of_week: 6,
      starts_at: "14:00",
      ends_at: "16:00",
    });
  });

  it("rejects an end before the start and an invalid day", () => {
    const errors = errorsOf(
      parseSchedule({ class_id: ID, day_of_week: "7", starts_at: "16:00", ends_at: "15:00" }),
    );
    expect(errors).toHaveProperty("ends_at");
    expect(errors).toHaveProperty("day_of_week");
  });
});

describe("parseVenue and parseFeePlan", () => {
  it("only accepts https map links", () => {
    expect(
      errorsOf(parseVenue({ name: "Hall", town: "Town", map_url: "javascript:alert(1)" })),
    ).toHaveProperty("map_url");
    expect(parseVenue({ name: "Hall", town: "Town", map_url: "https://maps.example/x" }).ok).toBe(
      true,
    );
  });

  it("parses rupee amounts and date ranges", () => {
    const result = parseFeePlan({
      class_id: ID,
      name: "Standard",
      monthly_fee_lkr: "2,500",
      valid_from: "2027-01-01",
      is_active: "on",
    });
    expect(result.ok && result.data).toMatchObject({
      monthly_fee_lkr: 2500,
      admission_fee_lkr: 0,
      is_active: true,
      valid_until: null,
    });

    const errors = errorsOf(
      parseFeePlan({
        class_id: ID,
        name: "X",
        monthly_fee_lkr: "-5",
        valid_from: "2027-02-01",
        valid_until: "2027-01-01",
      }),
    );
    expect(Object.keys(errors).sort()).toEqual(["monthly_fee_lkr", "valid_until"]);
  });
});

describe("site content parsers", () => {
  it("requires FAQs in both languages", () => {
    expect(Object.keys(errorsOf(parseFaq({ question_en: "Q", answer_en: "A" }))).sort()).toEqual([
      "answer_si",
      "question_si",
    ]);
  });

  it("refuses to publish a testimonial without consent", () => {
    const base = { student_name: "A Student", quote_si: "හොඳ පන්තියක්" };
    expect(errorsOf(parseTestimonial({ ...base, is_published: "on" }))).toHaveProperty(
      "is_published",
    );
    expect(parseTestimonial({ ...base, is_published: "on", consent_recorded: "on" }).ok).toBe(true);
    expect(errorsOf(parseTestimonial({ student_name: "X" }))).toHaveProperty("quote_si");
  });

  it("parses gallery details and checks uploads", () => {
    expect(parseGalleryItem({ taken_on: "2027-03-01", is_published: "on" }).ok).toBe(true);
    expect(validateImage({ type: "image/webp", size: 1000 })).toEqual({
      ok: true,
      extension: "webp",
    });
    expect(validateImage({ type: "image/svg+xml", size: 1000 }).ok).toBe(false);
    expect(validateImage({ type: "image/png", size: 6 * 1024 * 1024 }).ok).toBe(false);
    expect(validateImage(null).ok).toBe(false);
  });
});

describe("settings parsers", () => {
  it("turns empty fields into deletions and checks contact formats", () => {
    const result = parseSiteInfo({
      teacher_bio_si: "ගුරුවරයා",
      contact_phone: "077 123 4567",
      social_youtube: "",
    });
    expect(result.ok && result.data).toEqual(
      expect.arrayContaining([
        { key: "teacher.bio", value: { en: null, si: "ගුරුවරයා" } },
        { key: "contact.phone", value: "0771234567" },
        { key: "social.youtube", value: null },
        { key: "contact.email", value: null },
      ]),
    );

    const errors = errorsOf(
      parseSiteInfo({ contact_email: "nope", social_facebook: "http://fb.example" }),
    );
    expect(Object.keys(errors).sort()).toEqual(["contact_email", "social_facebook"]);
  });

  it("only adds result figures that are confirmed as verified", () => {
    expect(errorsOf(parseHighlight({ value: "42", label_en: "A passes" }))).toHaveProperty(
      "verified",
    );
    expect(parseHighlight({ value: "42", label_en: "A passes", verified: "on" }).ok).toBe(true);
  });

  it("requires an https link and a title for resources", () => {
    expect(errorsOf(parseResource({ url: "ftp://x", kind: "pdf" }))).toMatchObject({
      url: expect.any(String),
      title_si: expect.any(String),
    });
    const result = parseResource({
      title_si: "ප්‍රශ්න පත්‍රය",
      url: "https://files.example/p.pdf",
      kind: "pdf",
      grade: "10",
    });
    expect(result.ok && result.data).toMatchObject({ kind: "pdf", grade: 10 });
  });

  it("round-trips stored lists through the public parsers", () => {
    const highlights = [{ value: "42", label_en: "A passes", label_si: null }];
    expect(parseHighlights(highlights).map(highlightToStored)).toEqual(highlights);

    const resources = [
      {
        title_en: "P1",
        title_si: null,
        url: "https://files.example/p1.pdf",
        kind: "pdf" as const,
        grade: 10,
      },
    ];
    expect(parseResources(resources).map(resourceToStored)).toEqual(resources);
  });

  it("removes list items by index safely", () => {
    expect(removeAt(["a", "b", "c"], 1)).toEqual(["a", "c"]);
    expect(removeAt(["a"], 5)).toBeNull();
    expect(removeAt(["a"], Number.NaN)).toBeNull();
    expect(removeAt(["a"], -1)).toBeNull();
  });
});
