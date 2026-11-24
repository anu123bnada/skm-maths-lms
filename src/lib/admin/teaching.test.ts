import { describe, expect, it } from "vitest";

import {
  changedColumns,
  colomboLocalToIso,
  isoToColomboLocal,
  parseAnnouncement,
  parseAttendance,
  parseAuditFilters,
  parseBankForm,
  parseQualificationsForm,
  parseLiveSession,
  parseResults,
} from "./teaching";

const A = "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b";
const B = "7a1c9e3b-5d2f-4a8c-9e1b-3f5a7c9e1b2d";

function errors<T>(r: { ok: true; data: T } | { ok: false; errors: Record<string, string> }) {
  return r.ok ? {} : r.errors;
}

describe("Sri Lanka time", () => {
  it("converts local input to UTC and back", () => {
    expect(colomboLocalToIso("2026-11-20T18:30")).toBe("2026-11-20T13:00:00.000Z");
    expect(isoToColomboLocal("2026-11-20T13:00:00.000Z")).toBe("2026-11-20T18:30");
    expect(isoToColomboLocal(null)).toBe("");
  });
  it("rejects impossible dates and bad formats", () => {
    expect(colomboLocalToIso("2026-02-31T10:00")).toBeNull();
    expect(colomboLocalToIso("2026-11-20 18:30")).toBeNull();
    expect(colomboLocalToIso("2026-11-20T24:00")).toBeNull();
  });
});

describe("parseAttendance", () => {
  it("collects entries and notes", () => {
    const r = parseAttendance({
      class_id: A,
      date: "2026-11-20",
      [`status_${B}`]: "late",
      [`note_${B}`]: " bus ",
    });
    expect(r.ok && r.data.entries).toEqual([{ student_id: B, status: "late", note: "bus" }]);
  });
  it("rejects bad statuses, ids, dates and empty sheets", () => {
    expect(
      errors(parseAttendance({ class_id: A, date: "2026-11-20", [`status_${B}`]: "gone" })).sheet,
    ).toBeTruthy();
    expect(
      errors(parseAttendance({ class_id: A, date: "2026-11-20", status_nope: "present" })).sheet,
    ).toBeTruthy();
    expect(errors(parseAttendance({ class_id: A, date: "2026-13-40" })).date).toBeTruthy();
    expect(errors(parseAttendance({ class_id: A, date: "2026-11-20" })).sheet).toBeTruthy();
  });
});

describe("parseResults", () => {
  const base = {
    class_id: A,
    title: "Paper 1",
    exam_date: "2026-11-15",
    exam_kind: "term_test",
    max_marks: "50",
  };
  it("skips blank marks and accepts decimals", () => {
    const r = parseResults({ ...base, [`marks_${A}`]: "42.5", [`marks_${B}`]: "" });
    expect(r.ok && r.data.entries).toEqual([
      { student_id: A, marks: 42.5, status: "graded", feedback: null },
    ]);
  });
  it("rejects marks above the maximum, non-numbers and empty sheets", () => {
    expect(errors(parseResults({ ...base, [`marks_${A}`]: "51" }))[`marks_${A}`]).toBeTruthy();
    expect(errors(parseResults({ ...base, [`marks_${A}`]: "abc" }))[`marks_${A}`]).toBeTruthy();
    expect(errors(parseResults({ ...base, [`marks_${A}`]: "-3" }))[`marks_${A}`]).toBeTruthy();
    expect(errors(parseResults(base)).sheet).toBeTruthy();
  });
  it("keeps a trimmed teacher feedback and refuses an over-long one", () => {
    const ok = parseResults({ ...base, [`marks_${A}`]: "40", [`feedback_${A}`]: "  Good work  " });
    expect(ok.ok && ok.data.entries[0]!.feedback).toBe("Good work");
    const long = parseResults({
      ...base,
      [`marks_${A}`]: "40",
      [`feedback_${A}`]: "x".repeat(501),
    });
    expect(errors(long)[`feedback_${A}`]).toBeTruthy();
  });

  it("keeps a typed zero as a real mark and records absent / not submitted without one", () => {
    const r = parseResults({
      ...base,
      [`marks_${A}`]: "0",
      [`marks_${B}`]: "35",
      [`status_${B}`]: "absent",
    });
    expect(r.ok && r.data.entries).toEqual(
      expect.arrayContaining([
        { student_id: A, marks: 0, status: "graded", feedback: null },
        { student_id: B, marks: null, status: "absent", feedback: null },
      ]),
    );
    const s = parseResults({ ...base, [`status_${A}`]: "not_submitted" });
    expect(s.ok && s.data.entries).toEqual([
      { student_id: A, marks: null, status: "not_submitted", feedback: null },
    ]);
  });
  it("rejects an unknown status and a pass mark above the maximum", () => {
    expect(
      errors(parseResults({ ...base, [`marks_${A}`]: "5", [`status_${A}`]: "late" }))[
        `status_${A}`
      ],
    ).toBeTruthy();
    expect(
      errors(parseResults({ ...base, pass_marks: "60", [`marks_${A}`]: "5" })).pass_marks,
    ).toBeTruthy();
  });
  it("accepts assessment type, topic and pass mark, and derives the legacy kind", () => {
    const noKind = { ...base, exam_kind: undefined };
    const r = parseResults({
      ...noKind,
      assessment_type: "term",
      topic: "Algebra",
      pass_marks: "20",
      [`marks_${A}`]: "30",
    });
    expect(r.ok && r.data).toMatchObject({
      assessment_type: "term",
      exam_kind: "term_test",
      topic: "Algebra",
      pass_marks: 20,
    });
    expect(
      errors(parseResults({ ...noKind, assessment_type: "yearly", [`marks_${A}`]: "1" }))
        .assessment_type,
    ).toBeTruthy();
    expect(
      errors(parseResults({ ...noKind, topic: "x".repeat(201), [`marks_${A}`]: "1" })).topic,
    ).toBeTruthy();
  });
  it("requires title, date and a known kind", () => {
    const e = errors(parseResults({ ...base, title: "", exam_kind: "x", exam_date: "" }));
    expect(Object.keys(e)).toEqual(expect.arrayContaining(["title", "exam_kind", "exam_date"]));
  });
});

describe("parseAnnouncement", () => {
  const base = { audience: "students", title_en: "Hi", title_si: "හායි", status: "published" };
  it("accepts a simple notice and converts times", () => {
    const r = parseAnnouncement({
      ...base,
      publish_at: "2026-11-20T08:00",
      expires_at: "2026-11-21T08:00",
    });
    expect(r.ok && r.data.publish_at).toBe("2026-11-20T02:30:00.000Z");
  });
  it("needs a class or grade for targeted audiences, and none otherwise", () => {
    expect(errors(parseAnnouncement({ ...base, audience: "class" })).class_id).toBeTruthy();
    expect(errors(parseAnnouncement({ ...base, audience: "grade" })).grade_id).toBeTruthy();
    const r = parseAnnouncement({ ...base, audience: "students", class_id: A });
    expect(r.ok && r.data.class_id).toBeNull();
  });
  it("rejects expiry before publish and missing titles", () => {
    expect(
      errors(
        parseAnnouncement({
          ...base,
          publish_at: "2026-11-21T08:00",
          expires_at: "2026-11-20T08:00",
        }),
      ).expires_at,
    ).toBeTruthy();
    expect(errors(parseAnnouncement({ ...base, title_si: "" })).title_si).toBeTruthy();
  });
});

describe("parseLiveSession", () => {
  const base = {
    class_id: A,
    title: "Revision",
    starts_at: "2026-12-01T18:00",
    ends_at: "2026-12-01T19:30",
    status: "scheduled",
  };
  it("accepts https links only", () => {
    expect(parseLiveSession({ ...base, join_url: "https://meet.example.test/x" }).ok).toBe(true);
    expect(
      errors(parseLiveSession({ ...base, join_url: "http://meet.example.test/x" })).join_url,
    ).toBeTruthy();
    expect(
      errors(parseLiveSession({ ...base, join_url: "javascript:alert(1)" })).join_url,
    ).toBeTruthy();
  });
  it("requires the end after the start", () => {
    expect(errors(parseLiveSession({ ...base, ends_at: "2026-12-01T17:00" })).ends_at).toBeTruthy();
  });
});

describe("audit helpers", () => {
  it("normalises filters and drops hostile values", () => {
    expect(parseAuditFilters({ table: "results", action: "UPDATE", actor: A, page: "3" })).toEqual({
      table: "results",
      action: "UPDATE",
      actor: A,
      page: 3,
    });
    expect(
      parseAuditFilters({ table: "x; drop table", action: "TRUNCATE", actor: "nope", page: "-1" }),
    ).toEqual({
      table: "",
      action: "",
      actor: "",
      page: 1,
    });
  });
  it("lists changed columns without exposing values", () => {
    expect(
      changedColumns({ a: 1, b: 2, updated_at: "x" }, { a: 1, b: 3, updated_at: "y", c: 1 }),
    ).toEqual(["b", "c"]);
    expect(changedColumns(null, { a: 1 })).toEqual([]);
  });
});

describe("parseBankForm", () => {
  const ok = {
    bank: "Example Bank",
    branch: "Town",
    account_name: "A B",
    account_no: "1234 5678-90",
  };
  it("accepts real details and strips spaces from the account number", () => {
    const r = parseBankForm(ok);
    expect(r.ok && r.data.account_no).toBe("1234567890");
  });
  it("refuses blanks, placeholders and non-digit account numbers", () => {
    expect(Object.keys(errors(parseBankForm({})))).toHaveLength(4);
    expect(errors(parseBankForm({ ...ok, bank: "PLACEHOLDER" })).bank).toBeTruthy();
    expect(errors(parseBankForm({ ...ok, account_no: "12ab" })).account_no).toBeTruthy();
  });
});

describe("parseQualificationsForm", () => {
  it("pairs lines by position and drops blank ones", () => {
    const r = parseQualificationsForm({
      qualifications_en: "BSc Mathematics\n\nTeaching 10 years",
      qualifications_si: "ගණිත උපාධිය\n\n",
    });
    expect(r.ok && r.data).toEqual([
      { en: "BSc Mathematics", si: "ගණිත උපාධිය" },
      { en: "Teaching 10 years", si: "" },
    ]);
  });
  it("returns an empty list for empty boxes, and refuses placeholders and over-long lines", () => {
    const empty = parseQualificationsForm({});
    expect(empty.ok && empty.data).toEqual([]);
    expect(
      errors(parseQualificationsForm({ qualifications_en: "PLACEHOLDER" })).qualifications_en,
    ).toBeTruthy();
    expect(
      errors(parseQualificationsForm({ qualifications_en: "x".repeat(161) })).qualifications_en,
    ).toBeTruthy();
  });
});
