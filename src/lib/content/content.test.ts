import { describe, expect, it } from "vitest";

import { lockReason } from "./access";
import {
  checkLessonFile,
  downloadName,
  lessonFilePath,
  pathBelongsToLesson,
  startsWithPdfMagic,
} from "./files";
import { monthToDate, parseFileResourceMeta, parseLesson, parseLinkResource } from "./validation";
import { embedUrlFor, parseVideoUrl } from "./video";

const ID = "3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const TODAY = "2027-01-15";

describe("video links", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ?t=10", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://m.youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
  ])("accepts YouTube %s", (url, id) => {
    const v = parseVideoUrl(url)!;
    expect(v.provider).toBe("youtube");
    expect(v.videoId).toBe(id);
    expect(v.embedUrl).toBe(`https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`);
  });

  it("accepts Vimeo, including unlisted hashes", () => {
    expect(parseVideoUrl("https://vimeo.com/123456789")!.embedUrl).toBe(
      "https://player.vimeo.com/video/123456789?dnt=1",
    );
    const unlisted = parseVideoUrl("https://vimeo.com/123456789/abcdef1234")!;
    expect(unlisted.url).toBe("https://vimeo.com/123456789/abcdef1234");
    expect(unlisted.embedUrl).toBe("https://player.vimeo.com/video/123456789?h=abcdef1234&dnt=1");
    expect(
      parseVideoUrl("https://player.vimeo.com/video/123456789?h=abcdef1234")!.embedUrl,
    ).toContain("h=abcdef1234");
  });

  it.each([
    "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://evil.example/watch?v=dQw4w9WgXcQ",
    "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=short",
    "https://user:pw@www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://vimeo.com/notanumber",
    "javascript:alert(1)",
    "not a url",
    "",
  ])("rejects %s", (url) => {
    expect(parseVideoUrl(url)).toBeNull();
  });

  it("only embeds stored links that still pass the allow-list", () => {
    expect(embedUrlFor("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toContain(
      "youtube-nocookie.com",
    );
    expect(embedUrlFor("https://video.example.test/1")).toBeNull();
    expect(embedUrlFor(null)).toBeNull();
  });
});

describe("lesson files", () => {
  it("accepts PDFs and images within the size limit only", () => {
    expect(checkLessonFile({ type: "application/pdf", size: 1000 })).toEqual({
      ok: true,
      extension: "pdf",
    });
    expect(checkLessonFile({ type: "image/png", size: 1000 }).ok).toBe(true);
    expect(checkLessonFile({ type: "application/zip", size: 1000 }).ok).toBe(false);
    expect(checkLessonFile({ type: "text/html", size: 1000 }).ok).toBe(false);
    expect(checkLessonFile({ type: "application/pdf", size: 0 }).ok).toBe(false);
    expect(checkLessonFile({ type: "application/pdf", size: 51 * 1024 * 1024 }).ok).toBe(false);
  });

  it("keeps paths inside the lesson's folder", () => {
    const path = lessonFilePath(ID, "abc", "pdf");
    expect(path).toBe(`${ID}/abc.pdf`);
    expect(pathBelongsToLesson(path, ID)).toBe(true);
    expect(pathBelongsToLesson(`${ID}/../other/x.pdf`, ID)).toBe(false);
    expect(pathBelongsToLesson("other/x.pdf", ID)).toBe(false);
  });

  it("builds a safe download name", () => {
    expect(downloadName('Algebra: "notes"/1', `${ID}/a.pdf`)).toBe("Algebra notes 1.pdf");
    expect(downloadName("   ", `${ID}/a.pdf`)).toBe("lesson-file.pdf");
  });
});

describe("why a lesson is locked", () => {
  const active = { status: "active", accessExpiresOn: null };
  const facts = { isFreePreview: false, enrollment: active, monthPaid: true, today: TODAY };

  it("is open when enrolled, current and paid", () => {
    expect(lockReason(facts)).toBeNull();
  });
  it("is open for a free preview whatever else is true", () => {
    expect(
      lockReason({ ...facts, isFreePreview: true, enrollment: null, monthPaid: false }),
    ).toBeNull();
  });
  it("explains each way to be locked", () => {
    expect(lockReason({ ...facts, enrollment: null })).toBe("not_enrolled");
    expect(
      lockReason({ ...facts, enrollment: { status: "cancelled", accessExpiresOn: null } }),
    ).toBe("not_enrolled");
    expect(lockReason({ ...facts, enrollment: { status: "pending", accessExpiresOn: null } })).toBe(
      "enrollment_pending",
    );
    expect(
      lockReason({ ...facts, enrollment: { status: "active", accessExpiresOn: "2027-01-14" } }),
    ).toBe("access_ended");
    expect(lockReason({ ...facts, enrollment: { status: "paused", accessExpiresOn: null } })).toBe(
      "access_ended",
    );
    expect(lockReason({ ...facts, monthPaid: false })).toBe("unpaid_month");
  });
  it("treats the expiry date as the last day of access", () => {
    expect(
      lockReason({ ...facts, enrollment: { status: "active", accessExpiresOn: TODAY } }),
    ).toBeNull();
  });
});

describe("authoring validation", () => {
  it("turns a month input into the first of the month", () => {
    expect(monthToDate("2027-03")).toBe("2027-03-01");
    expect(monthToDate("2027-13")).toBeNull();
    expect(monthToDate("March")).toBeNull();
  });

  it("requires both languages and a month for a lesson", () => {
    const bad = parseLesson({ class_id: ID });
    expect(bad.ok).toBe(false);
    if (!bad.ok)
      expect(Object.keys(bad.errors)).toEqual(
        expect.arrayContaining(["title_en", "title_si", "billing_month"]),
      );

    const good = parseLesson({
      class_id: ID,
      title_en: "A",
      title_si: "අ",
      billing_month: "2027-01",
      is_free_preview: "on",
    });
    expect(good).toMatchObject({
      ok: true,
      data: { billing_month: "2027-01-01", is_free_preview: true, sort_order: 0 },
    });
  });

  it("stores a normalised, allow-listed video and rejects other hosts", () => {
    const ok = parseLinkResource({
      lesson_id: ID,
      kind: "video",
      title: "Rec",
      url: "https://youtu.be/dQw4w9WgXcQ",
      duration_minutes: "45",
    });
    expect(ok).toMatchObject({
      ok: true,
      data: {
        kind: "video",
        external_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        video_provider: "youtube",
        duration_seconds: 2700,
        storage_path: null,
      },
    });
    const bad = parseLinkResource({
      lesson_id: ID,
      kind: "video",
      title: "Rec",
      url: "https://example.com/v.mp4",
    });
    expect(bad.ok).toBe(false);
  });

  it("accepts only https for plain links, and cannot create file kinds this way", () => {
    expect(
      parseLinkResource({ lesson_id: ID, kind: "link", title: "x", url: "http://example.com" }).ok,
    ).toBe(false);
    expect(
      parseLinkResource({ lesson_id: ID, kind: "link", title: "x", url: "https://example.com" }).ok,
    ).toBe(true);
    expect(
      parseLinkResource({ lesson_id: ID, kind: "pdf", title: "x", url: "https://example.com" }).ok,
    ).toBe(false);
  });

  it("validates file metadata", () => {
    expect(parseFileResourceMeta({ lesson_id: ID, kind: "worksheet", title: "WS" })).toMatchObject({
      ok: true,
    });
    expect(parseFileResourceMeta({ lesson_id: "x", kind: "video", title: "" }).ok).toBe(false);
  });
});

describe("PDF header check", () => {
  it("accepts %PDF- and rejects anything else, including short or missing data", () => {
    expect(startsWithPdfMagic(new TextEncoder().encode("%PDF-1.7"))).toBe(true);
    expect(startsWithPdfMagic(new TextEncoder().encode("<html>"))).toBe(false);
    expect(startsWithPdfMagic(new TextEncoder().encode("%PD"))).toBe(false);
    expect(startsWithPdfMagic(undefined)).toBe(false);
  });
});
