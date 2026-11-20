import { describe, expect, it } from "vitest";

import { createRateLimiter, normalisePhone, validateContact } from "./contact";
import {
  cleanText,
  formatLkr,
  formatTime,
  parseGradeParam,
  parseHighlights,
  parseQualifications,
  parseResources,
  pick,
  safeHttpsUrl,
  safeMediaPath,
  toLocalized,
} from "./public-content";

describe("pick", () => {
  it("returns the requested language and falls back to the other", () => {
    expect(pick("si", { en: "Algebra", si: "වීජ ගණිතය" })).toBe("වීජ ගණිතය");
    expect(pick("si", { en: "Algebra", si: null })).toBe("Algebra");
    expect(pick("en", { en: "  ", si: "වීජ ගණිතය" })).toBe("වීජ ගණිතය");
    expect(pick("en", { en: null, si: null })).toBe("");
  });
});

describe("cleanText", () => {
  it("treats placeholders and blanks as missing", () => {
    expect(cleanText("PLACEHOLDER")).toBeNull();
    expect(cleanText("Placeholder - teacher biography")).toBeNull();
    expect(cleanText("   ")).toBeNull();
    expect(cleanText(42)).toBeNull();
    expect(cleanText(" 077 123 4567 ")).toBe("077 123 4567");
  });
});

describe("toLocalized", () => {
  it("accepts an object or a bare string", () => {
    expect(toLocalized({ en: "Hi", si: "PLACEHOLDER" })).toEqual({ en: "Hi", si: null });
    expect(toLocalized("Hi")).toEqual({ en: "Hi", si: null });
    expect(toLocalized(null)).toEqual({ en: null, si: null });
  });
});

describe("safeHttpsUrl", () => {
  it("allows only absolute https links", () => {
    expect(safeHttpsUrl("https://youtube.com/@x")).toBe("https://youtube.com/@x");
    for (const bad of ["http://x.test", "javascript:alert(1)", "/relative", "PLACEHOLDER", 5]) {
      expect(safeHttpsUrl(bad)).toBeNull();
    }
  });
});

describe("formatTime", () => {
  it("formats 24-hour database times in both languages", () => {
    expect(formatTime("16:30:00", "en")).toBe("4.30 p.m.");
    expect(formatTime("08:00:00", "en")).toBe("8.00 a.m.");
    expect(formatTime("12:00:00", "en")).toBe("12.00 p.m.");
    expect(formatTime("00:15:00", "en")).toBe("12.15 a.m.");
    expect(formatTime("16:30:00", "si")).toBe("ප.ව. 4.30");
    expect(formatTime("08:00:00", "si")).toBe("පෙ.ව. 8.00");
  });

  it("returns unparseable input unchanged", () => {
    expect(formatTime("soon", "en")).toBe("soon");
    expect(formatTime("25:00", "en")).toBe("25:00");
  });
});

describe("formatLkr", () => {
  it("formats rupees with grouping", () => {
    expect(formatLkr(2500, "en")).toBe("Rs. 2,500");
    expect(formatLkr(2500, "si")).toBe("රු. 2,500");
  });
});

describe("parseHighlights", () => {
  it("keeps valid entries and drops the rest", () => {
    const parsed = parseHighlights([
      { value: "42", label_en: "A passes" },
      { value: 9, label_si: "දිස්ත්‍රික් ජයග්‍රහණ" },
      { value: "", label_en: "No value" },
      { value: "7" },
      "nonsense",
      null,
    ]);
    expect(parsed).toEqual([
      { value: "42", label: { en: "A passes", si: null } },
      { value: "9", label: { en: null, si: "දිස්ත්‍රික් ජයග්‍රහණ" } },
    ]);
  });

  it("returns nothing for missing or malformed settings", () => {
    expect(parseHighlights(undefined)).toEqual([]);
    expect(parseHighlights("PLACEHOLDER")).toEqual([]);
    expect(parseHighlights({})).toEqual([]);
  });
});

describe("parseResources", () => {
  it("requires a title and an https link", () => {
    const parsed = parseResources([
      { title_en: "Paper 1", url: "https://files.test/p1.pdf", kind: "pdf", grade: 10 },
      { title_en: "Odd kind", url: "https://files.test/x", kind: "exe", grade: 99 },
      { title_en: "Insecure", url: "http://files.test/p2.pdf" },
      { url: "https://files.test/untitled.pdf" },
    ]);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({ kind: "pdf", grade: 10 });
    expect(parsed[1]).toMatchObject({ kind: "link", grade: null });
  });
});

describe("parseGradeParam", () => {
  it("accepts grades 6 to 11 only", () => {
    expect(parseGradeParam("6")).toBe(6);
    expect(parseGradeParam("11")).toBe(11);
    expect(parseGradeParam(["10", "7"])).toBe(10);
    for (const bad of ["5", "12", "abc", "10; drop table", "", undefined]) {
      expect(parseGradeParam(bad)).toBeNull();
    }
  });
});

describe("validateContact", () => {
  const valid = {
    name: "Nimal Perera",
    phone: "077 123 4567",
    email: "",
    message: "I want to join Grade 10.",
  };

  it("accepts a valid message and normalises it", () => {
    const result = validateContact(valid);
    expect(result).toEqual({
      ok: true,
      data: {
        full_name: "Nimal Perera",
        phone: "0771234567",
        email: null,
        message: "I want to join Grade 10.",
      },
    });
  });

  it("accepts email instead of phone", () => {
    const result = validateContact({ ...valid, phone: "", email: "Parent@Example.com" });
    expect(result.ok && result.data.email).toBe("parent@example.com");
  });

  it("requires a name, a way to reply and a real message", () => {
    const result = validateContact({ name: " ", phone: "", email: "", message: "hi" });
    expect(result).toEqual({
      ok: false,
      errors: { name: "name", phone: "contact", message: "message" },
    });
  });

  it("rejects malformed phone numbers and emails", () => {
    const result = validateContact({ ...valid, phone: "12ab", email: "not-an-email" });
    expect(result).toEqual({ ok: false, errors: { phone: "phone", email: "email" } });
  });

  it("rejects over-long input and non-string values", () => {
    expect(validateContact({ ...valid, message: "x".repeat(4001) }).ok).toBe(false);
    expect(validateContact({ ...valid, name: "x".repeat(121) }).ok).toBe(false);
    expect(validateContact({ name: {}, phone: 1, email: null, message: [] }).ok).toBe(false);
  });
});

describe("normalisePhone", () => {
  it("strips separators", () => {
    expect(normalisePhone("+94 (77) 123-4567")).toBe("+94771234567");
  });
});

describe("createRateLimiter", () => {
  it("allows up to the limit per window, per key", () => {
    const allow = createRateLimiter(2, 1000);
    expect(allow("a", 0)).toBe(true);
    expect(allow("a", 10)).toBe(true);
    expect(allow("a", 20)).toBe(false);
    expect(allow("b", 20)).toBe(true);
    expect(allow("a", 1001)).toBe(true);
  });
});

describe("parseQualifications", () => {
  it("accepts strings and bilingual objects, drops placeholders", () => {
    const parsed = parseQualifications([
      "B.Sc. (example)",
      { en: "Example", si: "උදාහරණය" },
      "PLACEHOLDER",
      42,
    ]);
    expect(parsed).toEqual([
      { en: "B.Sc. (example)", si: null },
      { en: "Example", si: "උදාහරණය" },
    ]);
    expect(parseQualifications("nope")).toEqual([]);
  });
});

describe("safeMediaPath", () => {
  it("accepts plain storage paths only", () => {
    expect(safeMediaPath("teacher/portrait.jpg")).toBe("teacher/portrait.jpg");
    expect(safeMediaPath("../secret")).toBeNull();
    expect(safeMediaPath("/abs.png")).toBeNull();
    expect(safeMediaPath("a?b=c")).toBeNull();
    expect(safeMediaPath("PLACEHOLDER")).toBeNull();
  });
});
