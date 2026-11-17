import { describe, expect, it } from "vitest";

import { actionsFor, parseReview, reviewPatch } from "@/lib/admin/enrollment";
import { parseStudentAdmin, parseStudentFilters } from "@/lib/admin/validation";

import { colomboToday, isAccessCurrent } from "./access";
import { DISTRICTS, parseOnboarding } from "./validation";

const ID = "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b";
const ID2 = "7a1c9e3b-5d2f-4a8c-9e1b-3f5a7c9e1b2d";

const validOnboarding = {
  full_name: "Amara Perera",
  phone: "077 123 4567",
  whatsapp: "",
  grade_id: ID,
  academic_year_id: ID2,
  school: "Test College",
  district: "Gampaha",
  guardian_name: "Nimal Perera",
  guardian_relationship: "father",
  guardian_phone: "+94 71 234 5678",
  guardian_email: "",
  privacy_accepted: "on",
  guardian_consent: "on",
};

describe("parseOnboarding", () => {
  it("accepts a complete registration and normalises phone numbers", () => {
    const result = parseOnboarding(validOnboarding);
    expect(result.ok && result.data).toMatchObject({
      phone: "0771234567",
      guardian_phone: "+94712345678",
      whatsapp: null,
      district: "Gampaha",
      guardian_email: null,
    });
  });

  it("requires both consent boxes", () => {
    const result = parseOnboarding({
      ...validOnboarding,
      privacy_accepted: "",
      guardian_consent: "",
    });
    expect(result.ok).toBe(false);
    expect(result.codes).toEqual({ privacy_accepted: "required", guardian_consent: "required" });
  });

  it("rejects missing and malformed details with language-neutral codes", () => {
    const result = parseOnboarding({
      ...validOnboarding,
      full_name: "A",
      phone: "",
      guardian_phone: "12",
      guardian_email: "not-email",
      grade_id: "drop table",
      district: "Atlantis",
      guardian_relationship: "",
    });
    expect(result.codes).toEqual({
      full_name: "name",
      phone: "required",
      guardian_phone: "phone",
      guardian_email: "email",
      grade_id: "choice",
      district: "choice",
      guardian_relationship: "choice", // empty dropdown -> "choose one of the options"
    });
  });

  it("knows all 25 districts, each with a Sinhala name", () => {
    expect(DISTRICTS).toHaveLength(25);
    expect(DISTRICTS.every((d) => d.si.length > 0)).toBe(true);
  });
});

describe("enrolment review transitions", () => {
  const today = "2027-03-10";

  it("offers only the actions valid for each status", () => {
    expect(actionsFor("pending").map((a) => a.action)).toEqual(["approve", "reject"]);
    expect(actionsFor("active").map((a) => a.action)).toEqual(["pause", "complete", "cancel"]);
    expect(actionsFor("paused").map((a) => a.action)).toEqual(["resume", "complete", "cancel"]);
    expect(actionsFor("cancelled").map((a) => a.action)).toEqual(["reactivate"]);
  });

  it("approving starts access today with an optional end date", () => {
    const result = reviewPatch(
      { status: "pending", enrolledOn: "2027-03-01" },
      { id: ID, action: "approve", note: null, accessExpiresOn: "2027-12-31" },
      ID2,
      today,
    );
    expect(result.ok && result.patch).toMatchObject({
      status: "active",
      enrolled_on: today,
      ended_on: null,
      access_expires_on: "2027-12-31",
      reviewed_by: ID2,
    });
  });

  it("refuses an action from the wrong status, such as approving twice", () => {
    const result = reviewPatch(
      { status: "active", enrolledOn: today },
      { id: ID, action: "approve", note: null, accessExpiresOn: null },
      ID2,
      today,
    );
    expect(result.ok).toBe(false);
  });

  it("refuses an end date before the start date", () => {
    const result = reviewPatch(
      { status: "pending", enrolledOn: "2027-03-01" },
      { id: ID, action: "approve", note: null, accessExpiresOn: "2027-03-09" },
      ID2,
      today,
    );
    expect(result.ok).toBe(false);
  });

  it("ending an enrolment records the end date", () => {
    const result = reviewPatch(
      { status: "active", enrolledOn: "2027-01-01" },
      { id: ID, action: "complete", note: null, accessExpiresOn: null },
      ID2,
      today,
    );
    expect(result.ok && result.patch).toMatchObject({ status: "completed", ended_on: today });
  });

  it("requires a reason when rejecting", () => {
    expect(parseReview({ id: ID, action: "reject" }).ok).toBe(false);
    expect(parseReview({ id: ID, action: "reject", review_note: "Class is full" }).ok).toBe(true);
    expect(parseReview({ id: ID, action: "grant-free-access" }).ok).toBe(false);
  });
});

describe("access expiry", () => {
  it("treats the expiry date itself as the last day of access", () => {
    expect(isAccessCurrent({ status: "active", accessExpiresOn: "2027-03-10" }, "2027-03-10")).toBe(
      true,
    );
    expect(isAccessCurrent({ status: "active", accessExpiresOn: "2027-03-09" }, "2027-03-10")).toBe(
      false,
    );
    expect(isAccessCurrent({ status: "active", accessExpiresOn: null }, "2027-03-10")).toBe(true);
    expect(isAccessCurrent({ status: "pending", accessExpiresOn: null }, "2027-03-10")).toBe(false);
  });

  it("uses the Sri Lankan date, not UTC", () => {
    // 20:00 UTC on 9 March is 01:30 on 10 March in Colombo (UTC+5:30).
    expect(colomboToday(new Date("2027-03-09T20:00:00Z"))).toBe("2027-03-10");
  });
});

describe("student management input", () => {
  it("validates status, batch and admission number", () => {
    expect(
      parseStudentAdmin({
        status: "active",
        grade_id: ID,
        academic_year_id: ID2,
        admission_no: "SKM-2027-001",
      }).ok,
    ).toBe(true);
    const bad = parseStudentAdmin({
      status: "superuser",
      grade_id: "",
      academic_year_id: ID2,
      admission_no: "<script>",
    });
    expect(bad.ok ? {} : Object.keys(bad.errors).sort()).toEqual([
      "admission_no",
      "grade_id",
      "status",
    ]);
  });

  it("drops invalid list filters instead of failing", () => {
    expect(
      parseStudentFilters({
        q: "  perera ",
        grade: "12",
        year: "x",
        status: "deleted",
        page: "-3",
      }),
    ).toEqual({
      q: "perera",
      grade: null,
      year: null,
      status: null,
      page: 1,
    });
    expect(parseStudentFilters({ grade: "10", status: "pending", page: "2" })).toMatchObject({
      grade: 10,
      status: "pending",
      page: 2,
    });
  });
});
