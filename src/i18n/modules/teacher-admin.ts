import { defineMessages } from "./define";

/**
 * Strings for the Teacher admin module, available as `t.teacherAdmin`.
 * Owner: Agent 04 (Teacher Admin). Agent 01 added `dashboard` on 21 Nov 2026 for the release
 * (admin dashboard in Sinhala); the other admin screens are still English-only (see
 * docs/admin-upgrade-plan.md G11). Placeholders such as {n} are filled in by `fill()`.
 * Sinhala text still needs a native-speaker proofread (docs/qa/sinhala-review.md).
 */
export const teacherAdmin = defineMessages(
  {
    moduleName: "Teacher admin",
    dashboard: {
      metaTitle: "Overview",
      welcome: "Welcome",
      lead: "What needs attention today, and a summary of the school.",
      setupTitle: "Finish setting up",
      setupProgress: "{done} of {total} set up. Nothing is filled in for you.",
      setupItems: {
        grades: {
          label: "Grades 6 to 11 exist",
          hint: "Ask the developer to run the approved seed.",
        },
        year: {
          label: "A current academic year exists",
          hint: "Ask the developer to run the approved seed.",
        },
        phone: {
          label: "Contact phone entered",
          hint: "Settings → Teacher and contact details.",
        },
        email: {
          label: "Contact email entered",
          hint: "Settings → Teacher and contact details.",
        },
        bio: {
          label: "Teacher biography entered",
          hint: "Write it yourself; nothing is invented.",
        },
        bank: {
          label: "Bank details for fees entered",
          hint: "Students cannot pay until this is set.",
        },
        class: { label: "At least one published class", hint: "Classes & timetable." },
        plan: { label: "At least one active fee plan", hint: "Admin only." },
      },
      attentionTitle: "Needs attention",
      attention: {
        pendingStudents: "Pending registrations",
        enrollments: "Enrolment requests",
        payments: "Payments to verify",
        messages: "New messages",
        results: "Results not published",
      },
      feesTitle: "This month's fees",
      feesLead:
        "Invoices for {month}. Billed excludes waived and void invoices; collected counts verified payments only.",
      feesFailed: "Could not load this month's figures. Reload the page.",
      feesEmpty: "No invoices issued for this month yet. Issue them in Payments.",
      billed: "Billed",
      billedNote: "{n} invoice(s)",
      collected: "Collected",
      collectedNote: "{p}% of billed",
      outstanding: "Outstanding",
      outstandingNote: "Unpaid and in-review, less verified",
      waived: "Waived",
      waivedNote: "Not counted as billed",
      collectedBar: "Collected share of billed",
      gradeTitle: "Students by grade",
      gradeLead: "Active students in Grades 6 to 11.",
      gradeLabel: "Grade {n}",
      gradeEmpty: "No active students yet.",
      glanceTitle: "At a glance",
      glance: {
        students: "Active students",
        enrollments: "Active enrolments",
        classes: "Published classes",
        invoices: "Unpaid or in-review invoices",
        attendance: "Attendance marked today",
      },
      liveTitle: "Upcoming live sessions",
      liveEmpty: "No live sessions scheduled.",
      currency: "Rs.",
    },
  },
  {
    moduleName: "ගුරු පරිපාලනය",
    dashboard: {
      metaTitle: "සාරාංශය",
      welcome: "සාදරයෙන් පිළිගනිමු",
      lead: "අද අවධානය අවශ්‍ය දේවල් සහ පාසලේ සාරාංශය.",
      setupTitle: "සැකසුම සම්පූර්ණ කරන්න",
      setupProgress: "{total} න් {done}ක් සකසා ඇත. ඔබ වෙනුවෙන් කිසිවක් පුරවා නැත.",
      setupItems: {
        grades: {
          label: "6 සිට 11 දක්වා ශ්‍රේණි තිබීම",
          hint: "අනුමත මූලික දත්ත ධාවනය කරන ලෙස සංවර්ධකයාගෙන් ඉල්ලන්න.",
        },
        year: {
          label: "වත්මන් අධ්‍යයන වර්ෂයක් තිබීම",
          hint: "අනුමත මූලික දත්ත ධාවනය කරන ලෙස සංවර්ධකයාගෙන් ඉල්ලන්න.",
        },
        phone: {
          label: "සම්බන්ධතා දුරකථන අංකය ඇතුළත් කර ඇත",
          hint: "සැකසුම් → ගුරුවරයාගේ සහ සම්බන්ධතා විස්තර.",
        },
        email: {
          label: "සම්බන්ධතා ඊමේල් ලිපිනය ඇතුළත් කර ඇත",
          hint: "සැකසුම් → ගුරුවරයාගේ සහ සම්බන්ධතා විස්තර.",
        },
        bio: {
          label: "ගුරුවරයාගේ චරිතාපදානය ඇතුළත් කර ඇත",
          hint: "ඔබම ලියන්න; කිසිවක් සම්පාදනය කර නැත.",
        },
        bank: {
          label: "ගාස්තු සඳහා බැංකු විස්තර ඇතුළත් කර ඇත",
          hint: "මෙය සකසන තුරු සිසුන්ට ගෙවිය නොහැක.",
        },
        class: {
          label: "අවම වශයෙන් පළ කළ පන්තියක් තිබීම",
          hint: "පන්ති සහ කාලසටහන.",
        },
        plan: {
          label: "අවම වශයෙන් සක්‍රීය ගාස්තු සැලැස්මක් තිබීම",
          hint: "පරිපාලකයින්ට පමණි.",
        },
      },
      attentionTitle: "අවධානය අවශ්‍යයි",
      attention: {
        pendingStudents: "අනුමැතිය බලාපොරොත්තු ලියාපදිංචි වීම්",
        enrollments: "ඇතුළත් වීමේ ඉල්ලීම්",
        payments: "තහවුරු කළ යුතු ගෙවීම්",
        messages: "නව පණිවිඩ",
        results: "පළ නොකළ ප්‍රතිඵල",
      },
      feesTitle: "මෙම මාසයේ ගාස්තු",
      feesLead:
        "{month} සඳහා ඉන්වොයිස්. නිකුත් කළ මුදලට නිදහස් කළ සහ අවලංගු ඉන්වොයිස් ඇතුළත් නොවේ; එකතු කළ මුදලට තහවුරු කළ ගෙවීම් පමණක් ගණන් ගනී.",
      feesFailed: "මෙම මාසයේ සංඛ්‍යා පූරණය කළ නොහැකි විය. පිටුව නැවත පූරණය කරන්න.",
      feesEmpty: "මෙම මාසය සඳහා තවම ඉන්වොයිස් නිකුත් කර නැත. ගෙවීම් පිටුවෙන් ඒවා නිකුත් කරන්න.",
      billed: "නිකුත් කළ",
      billedNote: "ඉන්වොයිස් {n}",
      collected: "එකතු කළ",
      collectedNote: "නිකුත් කළ මුදලින් {p}%",
      outstanding: "ගෙවීමට ඇති",
      outstandingNote: "ගෙවා නැති සහ සමාලෝචනයේ ඇති, තහවුරු කළ ගෙවීම් අඩු කළ පසු",
      waived: "නිදහස් කළ",
      waivedNote: "නිකුත් කළ මුදලට ඇතුළත් නොවේ",
      collectedBar: "නිකුත් කළ මුදලින් එකතු කළ කොටස",
      gradeTitle: "ශ්‍රේණි අනුව සිසුන්",
      gradeLead: "6 සිට 11 දක්වා ශ්‍රේණිවල සක්‍රීය සිසුන්.",
      gradeLabel: "{n} ශ්‍රේණිය",
      gradeEmpty: "තවම සක්‍රීය සිසුන් නැත.",
      glanceTitle: "එක බැල්මකින්",
      glance: {
        students: "සක්‍රීය සිසුන්",
        enrollments: "සක්‍රීය ඇතුළත් වීම්",
        classes: "පළ කළ පන්ති",
        invoices: "ගෙවා නැති හෝ සමාලෝචනයේ ඇති ඉන්වොයිස්",
        attendance: "අද සලකුණු කළ පැමිණීම",
      },
      liveTitle: "ඉදිරි සජීවී පන්ති",
      liveEmpty: "සජීවී පන්ති කිසිවක් සැලසුම් කර නැත.",
      currency: "රු.",
    },
  },
);

/** Fills `{name}` placeholders in a dictionary string. */
export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
}
