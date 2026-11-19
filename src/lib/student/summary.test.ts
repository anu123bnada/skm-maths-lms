import { describe, expect, it } from "vitest";

import {
  classProgress,
  formatMarks,
  lessonState,
  safeAppPath,
  scorePercent,
  sessionPhase,
  summariseAttendance,
} from "./summary";
import { parseContactUpdate } from "./validation";

describe("summariseAttendance", () => {
  it("counts attended sessions and ignores excused ones in the rate", () => {
    const summary = summariseAttendance([
      { status: "present" },
      { status: "present" },
      { status: "late" },
      { status: "absent" },
      { status: "excused" },
    ]);
    expect(summary).toMatchObject({ present: 2, late: 1, absent: 1, excused: 1, total: 5 });
    expect(summary.ratePercent).toBe(75);
  });

  it("has no rate when nothing counts", () => {
    expect(summariseAttendance([]).ratePercent).toBeNull();
    expect(summariseAttendance([{ status: "excused" }]).ratePercent).toBeNull();
  });
});

describe("results helpers", () => {
  it("computes a whole-number percentage and guards a zero maximum", () => {
    expect(scorePercent(72.5, 100)).toBe(73);
    expect(scorePercent(45, 60)).toBe(75);
    expect(scorePercent(10, 0)).toBeNull();
  });

  it("formats marks without trailing zeros", () => {
    expect(formatMarks(72)).toBe("72");
    expect(formatMarks(72.5)).toBe("72.5");
    expect(formatMarks(72.456)).toBe("72.46");
  });
});

describe("lesson progress", () => {
  it("summarises completed lessons", () => {
    const lessons = [{ completed: true }, { completed: false }, { completed: false }];
    expect(classProgress(lessons)).toEqual({ total: 3, completed: 1, percent: 33 });
    expect(classProgress([])).toEqual({ total: 0, completed: 0, percent: 0 });
  });

  it("labels lesson state", () => {
    expect(lessonState({ completed: false, progressPercent: 0 })).toBe("notStarted");
    expect(lessonState({ completed: false, progressPercent: 10 })).toBe("inProgress");
    expect(lessonState({ completed: true, progressPercent: 100 })).toBe("completed");
  });
});

describe("sessionPhase", () => {
  const session = {
    status: "scheduled" as const,
    startsAt: "2026-11-20T10:00:00Z",
    endsAt: "2026-11-20T12:00:00Z",
  };
  it("moves from upcoming to live to ended with the clock", () => {
    expect(sessionPhase(session, new Date("2026-11-20T09:00:00Z"))).toBe("upcoming");
    expect(sessionPhase(session, new Date("2026-11-20T10:30:00Z"))).toBe("live");
    expect(sessionPhase(session, new Date("2026-11-20T12:00:00Z"))).toBe("ended");
  });
  it("respects cancelled and ended status", () => {
    expect(
      sessionPhase({ ...session, status: "cancelled" }, new Date("2026-11-20T10:30:00Z")),
    ).toBe("cancelled");
    expect(sessionPhase({ ...session, status: "ended" }, new Date("2026-11-20T09:00:00Z"))).toBe(
      "ended",
    );
  });
});

describe("safeAppPath", () => {
  it("only allows in-app paths", () => {
    expect(safeAppPath("/student/payments")).toBe("/student/payments");
    expect(safeAppPath("https://evil.example")).toBeNull();
    expect(safeAppPath("//evil.example")).toBeNull();
    expect(safeAppPath("/\\evil.example")).toBeNull();
    expect(safeAppPath(null)).toBeNull();
  });
});

describe("parseContactUpdate", () => {
  it("normalises phone numbers and allows an empty WhatsApp number", () => {
    const result = parseContactUpdate({
      phone: "077 123 4567",
      whatsapp: "",
      guardian_phone: "+94 71 234 5678",
    });
    expect(result.ok && result.data).toEqual({
      phone: "0771234567",
      whatsapp: null,
      guardian_phone: "+94712345678",
    });
  });

  it("requires the student's and guardian's numbers, with a code per field", () => {
    const result = parseContactUpdate({ phone: "", whatsapp: "12", guardian_phone: "abc" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.codes).toEqual({
        phone: "required",
        whatsapp: "phone",
        guardian_phone: "phone",
      });
    }
  });

  it("ignores fields a student may not change", () => {
    const result = parseContactUpdate({
      phone: "0771234567",
      guardian_phone: "0712345678",
      grade_id: "x",
      status: "active",
    });
    expect(result.ok && Object.keys(result.data).sort()).toEqual([
      "guardian_phone",
      "phone",
      "whatsapp",
    ]);
  });
});
