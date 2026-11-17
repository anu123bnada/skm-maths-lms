import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { getDictionary } from "@/i18n/dictionaries";
import type { PublicClass } from "@/lib/public-data";

import { ClassCard, GradeCard, ScheduleTable, toScheduleRows } from "./class-blocks";

// Test fixtures only. These values are never shown on the site.
const physical: PublicClass = {
  id: "c1",
  slug: "g10-theory",
  title: { en: "Grade 10 Theory", si: "10 ශ්‍රේණිය සිද්ධාන්ත" },
  description: { en: null, si: null },
  mode: "physical",
  gradeLevel: 10,
  venue: { name: "Test Hall", town: "Testville" },
  schedules: [
    { day: 6, startsAt: "14:00:00", endsAt: "16:00:00", note: { en: null, si: null } },
    { day: 1, startsAt: "16:30:00", endsAt: "18:30:00", note: { en: null, si: null } },
  ],
  monthlyFeeLkr: 2500,
};

const online: PublicClass = {
  ...physical,
  id: "c2",
  slug: "g7-online",
  title: { en: "Grade 7 Online", si: null },
  mode: "online",
  gradeLevel: 7,
  venue: null,
  schedules: [{ day: 0, startsAt: "08:00:00", endsAt: "10:00:00", note: { en: null, si: null } }],
  monthlyFeeLkr: null,
};

describe("toScheduleRows", () => {
  it("flattens sessions and orders them Monday first, then by time", () => {
    const rows = toScheduleRows([physical, online]);
    expect(rows.map((r) => `${r.day}@${r.startsAt}`)).toEqual([
      "1@16:30:00", // Monday
      "6@14:00:00", // Saturday
      "0@08:00:00", // Sunday comes last
    ]);
  });
});

describe("class rendering with published data", () => {
  const en = getDictionary("en");
  const si = getDictionary("si");

  it("shows days, times, venue and fee on a class card", () => {
    const html = renderToStaticMarkup(<ClassCard item={physical} locale="en" t={en} />);
    expect(html).toContain("Grade 10 Theory");
    expect(html).toContain("Monday");
    expect(html).toContain("4.30 p.m. – 6.30 p.m.");
    expect(html).toContain("Test Hall, Testville");
    expect(html).toContain("Rs. 2,500");
    expect(html).not.toContain(en.grades.scheduleEmpty);
  });

  it("falls back to English when a Sinhala title is missing, and labels online classes", () => {
    const html = renderToStaticMarkup(<ClassCard item={online} locale="si" t={si} />);
    expect(html).toContain("Grade 7 Online");
    expect(html).toContain("ඉරිදා");
    expect(html).toContain("පෙ.ව. 8.00");
    expect(html).not.toContain(si.gradePage.fee); // no fee published -> no fee row
  });

  it("renders every session in the timetable", () => {
    const html = renderToStaticMarkup(
      <ScheduleTable rows={toScheduleRows([physical, online])} locale="en" t={en} />,
    );
    for (const day of ["Monday", "Saturday", "Sunday"]) expect(html).toContain(day);
    expect(html).toContain("<table");
  });

  it("counts published sessions on a grade card, and says so when there are none", () => {
    const withData = renderToStaticMarkup(<GradeCard grade={10} sessions={2} locale="en" t={en} />);
    expect(withData).toContain('href="/classes/10"');
    expect(withData).toContain(en.grades.tracks.paper);
    expect(withData).not.toContain(en.grades.scheduleEmpty);

    const empty = renderToStaticMarkup(<GradeCard grade={6} sessions={0} locale="en" t={en} />);
    expect(empty).toContain(en.grades.scheduleEmpty);
    expect(empty).not.toContain(en.grades.tracks.paper);
  });
});
