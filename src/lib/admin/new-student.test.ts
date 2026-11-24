import { describe, expect, it } from "vitest";

import { parseNewStudent } from "./validation";

const UUID = "11111111-1111-4111-8111-111111111111";
const base = {
  full_name: "TEST Nadee Silva",
  admission_no: "",
  grade_id: UUID,
  academic_year_id: UUID,
  school: "",
  student_phone: "",
  guardian_name: "TEST Guardian",
  guardian_relationship: "mother",
  guardian_phone: "077 111 0001",
  guardian_whatsapp: "",
  guardian_email: "",
};

describe("parseNewStudent", () => {
  it("accepts a student with no email and no phone of their own", () => {
    const r = parseNewStudent(base);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.guardian_phone).toBe("0771110001");
      expect(r.data.student_phone).toBeNull();
      expect(r.data.guardian_email).toBeNull();
      expect(r.data.confirm_duplicate).toBe(false);
    }
  });

  it("requires the student name, grade, year, guardian name and a guardian phone", () => {
    const r = parseNewStudent({
      ...base,
      full_name: "",
      guardian_name: "",
      guardian_phone: "",
      grade_id: "",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual([
        "full_name",
        "grade_id",
        "guardian_name",
        "guardian_phone",
      ]);
    }
  });

  it("rejects malformed phone numbers, emails and admission numbers", () => {
    const r = parseNewStudent({
      ...base,
      guardian_phone: "abc",
      guardian_email: "nope",
      admission_no: "bad id!",
    });
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(Object.keys(r.errors).sort()).toEqual([
        "admission_no",
        "guardian_email",
        "guardian_phone",
      ]);
  });

  it("defaults the relationship and reads the duplicate confirmation box", () => {
    const r = parseNewStudent({ ...base, guardian_relationship: "", confirm_duplicate: "on" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.guardian_relationship).toBe("parent");
      expect(r.data.confirm_duplicate).toBe(true);
    }
  });
});
