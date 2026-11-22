import type { AppRole, Portal } from "@/lib/auth/roles";

/**
 * Single source of truth for every route in the three portals. Navigation,
 * placeholder screens, tests and docs/architecture.md are all derived from it.
 *
 * status
 *   "live"        the screen renders real UI (it may still show placeholder copy)
 *   "placeholder" the route exists and is access-controlled, but the feature is not built
 */
export type RouteDef = {
  key: string;
  path: string;
  portal: Portal;
  label: { en: string; si: string };
  /** Minimum role. Undefined = public. */
  minRole?: AppRole;
  /** Shown in the portal's main navigation. */
  nav: boolean;
  status: "live" | "placeholder";
  /** Tables the screen reads or writes (documentation aid). */
  tables: readonly string[];
};

// prettier-ignore
export const ROUTES = [
  // ------------------------------------------------------------------ public
  { key: "public.home", path: "/", portal: "public", nav: true, status: "live", label: { en: "Home", si: "මුල් පිටුව" }, tables: ["classes", "class_schedules", "testimonials", "faqs", "site_settings"] },
  { key: "public.about", path: "/about", portal: "public", nav: true, status: "live", label: { en: "About", si: "අප ගැන" }, tables: ["site_settings"] },
  { key: "public.classes", path: "/classes", portal: "public", nav: true, status: "live", label: { en: "Classes", si: "පන්ති" }, tables: ["classes", "grades", "fee_plans", "venues"] },
  { key: "public.grade", path: "/classes/[grade]", portal: "public", nav: false, status: "live", label: { en: "Grade details", si: "ශ්‍රේණි විස්තර" }, tables: ["classes", "class_schedules", "fee_plans", "venues"] },
  { key: "public.results", path: "/results", portal: "public", nav: true, status: "live", label: { en: "Results", si: "ප්‍රතිඵල" }, tables: ["site_settings", "testimonials"] },
  { key: "public.timetable", path: "/timetable", portal: "public", nav: true, status: "live", label: { en: "Timetable", si: "කාලසටහන" }, tables: ["class_schedules", "classes", "venues"] },
  { key: "public.resources", path: "/resources", portal: "public", nav: true, status: "live", label: { en: "Resources", si: "සම්පත්" }, tables: ["site_settings"] },
  { key: "public.contact", path: "/contact", portal: "public", nav: true, status: "live", label: { en: "Contact", si: "සම්බන්ධ වන්න" }, tables: ["contact_messages", "site_settings"] },
  { key: "public.faq", path: "/faq", portal: "public", nav: false, status: "live", label: { en: "FAQ", si: "නිතර අසන ප්‍රශ්න" }, tables: ["faqs"] },
  { key: "public.gallery", path: "/gallery", portal: "public", nav: false, status: "live", label: { en: "Gallery", si: "ඡායාරූප" }, tables: ["gallery_items"] },
  { key: "public.register", path: "/register", portal: "public", nav: false, status: "live", label: { en: "Register", si: "ලියාපදිංචි වන්න" }, tables: [] },
  { key: "public.login", path: "/login", portal: "public", nav: false, status: "live", label: { en: "Sign in", si: "ඇතුල් වන්න" }, tables: [] },
  { key: "public.privacy", path: "/privacy", portal: "public", nav: false, status: "live", label: { en: "Privacy policy", si: "රහස්‍යතා ප්‍රතිපත්තිය" }, tables: [] },
  { key: "public.terms", path: "/terms", portal: "public", nav: false, status: "live", label: { en: "Terms and conditions", si: "නියම සහ කොන්දේසි" }, tables: [] },

  // ----------------------------------------------------------------- student
  { key: "student.dashboard", path: "/student", portal: "student", minRole: "student", nav: true, status: "live", label: { en: "Dashboard", si: "මුල් පුවරුව" }, tables: ["enrollments", "invoices", "announcements", "live_sessions"] },
  { key: "student.onboarding", path: "/student/onboarding", portal: "student", minRole: "student", nav: false, status: "live", label: { en: "Complete registration", si: "ලියාපදිංචිය සම්පූර්ණ කරන්න" }, tables: ["students", "guardians"] },
  { key: "student.classes", path: "/student/classes", portal: "student", minRole: "student", nav: true, status: "live", label: { en: "My classes", si: "මගේ පන්ති" }, tables: ["enrollments", "classes", "lessons", "lesson_progress"] },
  { key: "student.courses", path: "/student/courses", portal: "student", minRole: "student", nav: true, status: "live", label: { en: "Browse classes", si: "පන්ති බලන්න" }, tables: ["classes", "class_schedules", "fee_plans", "enrollments"] },
  { key: "student.course", path: "/student/courses/[classId]", portal: "student", minRole: "student", nav: false, status: "live", label: { en: "Class", si: "පන්තිය" }, tables: ["classes", "enrollments", "enrollment_events"] },
  { key: "student.lesson", path: "/student/lessons/[lessonId]", portal: "student", minRole: "student", nav: false, status: "live", label: { en: "Lesson", si: "පාඩම" }, tables: ["lessons", "lesson_resources", "lesson_progress"] },
  { key: "student.live", path: "/student/live", portal: "student", minRole: "student", nav: true, status: "live", label: { en: "Live classes", si: "සජීවී පන්ති" }, tables: ["live_sessions"] },
  { key: "student.assessments", path: "/student/assessments", portal: "student", minRole: "student", nav: false, status: "placeholder", label: { en: "Papers & quizzes", si: "ප්‍රශ්න පත්‍ර" }, tables: ["assessments", "assessment_attempts"] },
  { key: "student.assessment", path: "/student/assessments/[assessmentId]", portal: "student", minRole: "student", nav: false, status: "placeholder", label: { en: "Paper", si: "ප්‍රශ්න පත්‍රය" }, tables: ["assessments", "questions", "question_options", "assessment_attempts", "attempt_answers"] },
  { key: "student.results", path: "/student/results", portal: "student", minRole: "student", nav: true, status: "live", label: { en: "My results", si: "මගේ ප්‍රතිඵල" }, tables: ["results", "assessment_attempts"] },
  { key: "student.attendance", path: "/student/attendance", portal: "student", minRole: "student", nav: true, status: "live", label: { en: "Attendance", si: "පැමිණීම" }, tables: ["attendance"] },
  { key: "student.payments", path: "/student/payments", portal: "student", minRole: "student", nav: true, status: "live", label: { en: "Payments", si: "ගෙවීම්" }, tables: ["invoices", "payments"] },
  { key: "student.receipt", path: "/student/payments/[invoiceId]/receipt", portal: "student", minRole: "student", nav: false, status: "live", label: { en: "Receipt", si: "රිසිට්පත" }, tables: ["invoices","payments"] },
  { key: "student.notices", path: "/student/notices", portal: "student", minRole: "student", nav: true, status: "live", label: { en: "Notices", si: "දැන්වීම්" }, tables: ["announcements", "notifications"] },
  { key: "student.practice", path: "/student/practice", portal: "student", minRole: "student", nav: true, status: "live", label: { en: "O/L practice", si: "සා/පෙළ පුහුණුව" }, tables: ["practice_topics", "practice_papers", "practice_questions", "practice_attempts", "practice_attempt_answers"] },
  { key: "student.practiceAttempt", path: "/student/practice/attempt/[attemptId]", portal: "student", minRole: "student", nav: false, status: "live", label: { en: "Practice quiz", si: "පුහුණු ප්‍රශ්නාවලිය" }, tables: ["practice_attempts","practice_attempt_questions","practice_attempt_answers"] },
  { key: "student.profile", path: "/student/profile", portal: "student", minRole: "student", nav: true, status: "live", label: { en: "Profile", si: "පැතිකඩ" }, tables: ["profiles", "students", "guardians"] },

  // ------------------------------------------------------------------- admin
  { key: "admin.dashboard", path: "/admin", portal: "admin", minRole: "staff", nav: true, status: "live", label: { en: "Overview", si: "සාරාංශය" }, tables: ["students", "payments", "enrollments"] },
  { key: "admin.students", path: "/admin/students", portal: "admin", minRole: "staff", nav: true, status: "live", label: { en: "Students", si: "සිසුන්" }, tables: ["students", "profiles", "guardians"] },
  { key: "admin.student", path: "/admin/students/[studentId]", portal: "admin", minRole: "staff", nav: false, status: "live", label: { en: "Student", si: "සිසුවා" }, tables: ["students", "guardians", "enrollments", "invoices", "student_notes"] },
  { key: "admin.classes", path: "/admin/classes", portal: "admin", minRole: "staff", nav: true, status: "live", label: { en: "Classes & timetable", si: "පන්ති සහ කාලසටහන" }, tables: ["classes", "class_schedules", "venues", "academic_years"] },
  { key: "admin.classNew", path: "/admin/classes/new", portal: "admin", minRole: "staff", nav: false, status: "live", label: { en: "New class", si: "නව පන්තිය" }, tables: ["classes", "academic_years", "grades", "venues"] },
  { key: "admin.class", path: "/admin/classes/[classId]", portal: "admin", minRole: "staff", nav: false, status: "live", label: { en: "Edit class", si: "පන්තිය සංස්කරණය" }, tables: ["classes", "class_schedules", "fee_plans"] },
  { key: "admin.enrollments", path: "/admin/enrollments", portal: "admin", minRole: "staff", nav: true, status: "live", label: { en: "Enrollments", si: "ඇතුළත් වීම්" }, tables: ["enrollments"] },
  { key: "admin.lessons", path: "/admin/lessons", portal: "admin", minRole: "staff", nav: true, status: "live", label: { en: "Lessons", si: "පාඩම්" }, tables: ["units", "lessons", "lesson_resources"] },
  { key: "admin.live", path: "/admin/live-sessions", portal: "admin", minRole: "staff", nav: true, status: "live", label: { en: "Live sessions", si: "සජීවී පන්ති" }, tables: ["live_sessions"] },
  { key: "admin.attendance", path: "/admin/attendance", portal: "admin", minRole: "staff", nav: true, status: "live", label: { en: "Attendance", si: "පැමිණීම" }, tables: ["attendance"] },
  { key: "admin.assessments", path: "/admin/assessments", portal: "admin", minRole: "staff", nav: false, status: "placeholder", label: { en: "Papers & quizzes", si: "ප්‍රශ්න පත්‍ර" }, tables: ["assessments", "questions", "question_options", "question_answer_keys", "attempt_answers"] },
  { key: "admin.results", path: "/admin/results", portal: "admin", minRole: "staff", nav: true, status: "live", label: { en: "Results", si: "ප්‍රතිඵල" }, tables: ["results"] },
  { key: "admin.payments", path: "/admin/payments", portal: "admin", minRole: "staff", nav: true, status: "live", label: { en: "Payments", si: "ගෙවීම්" }, tables: ["invoices", "payments"] },
  { key: "admin.announcements", path: "/admin/announcements", portal: "admin", minRole: "staff", nav: true, status: "live", label: { en: "Announcements", si: "දැන්වීම්" }, tables: ["announcements", "notifications"] },
  { key: "admin.practice", path: "/admin/practice", portal: "admin", minRole: "staff", nav: true, status: "live", label: { en: "O/L practice bank", si: "සා/පෙළ ප්‍රශ්න බැංකුව" }, tables: ["practice_topics", "practice_papers", "practice_questions", "practice_options", "practice_answer_keys", "practice_attempts"] },
  { key: "admin.practiceQuestions", path: "/admin/practice/questions", portal: "admin", minRole: "staff", nav: false, status: "live", label: { en: "Practice questions", si: "පුහුණු ප්‍රශ්න" }, tables: ["practice_questions","practice_options"] },
  { key: "admin.practiceQuestionNew", path: "/admin/practice/questions/new", portal: "admin", minRole: "staff", nav: false, status: "live", label: { en: "New practice question", si: "නව පුහුණු ප්‍රශ්නය" }, tables: ["practice_questions","practice_options","practice_answer_keys"] },
  { key: "admin.practiceQuestion", path: "/admin/practice/questions/[questionId]", portal: "admin", minRole: "staff", nav: false, status: "live", label: { en: "Edit practice question", si: "පුහුණු ප්‍රශ්නය සංස්කරණය" }, tables: ["practice_questions","practice_options","practice_answer_keys"] },
  { key: "admin.practiceMarking", path: "/admin/practice/marking", portal: "admin", minRole: "staff", nav: false, status: "live", label: { en: "Practice marking", si: "පුහුණු ලකුණු දීම" }, tables: ["practice_attempt_answers"] },
  { key: "admin.content", path: "/admin/site-content", portal: "admin", minRole: "staff", nav: true, status: "live", label: { en: "Website content", si: "වෙබ් අඩවි අන්තර්ගතය" }, tables: ["testimonials", "faqs", "gallery_items"] },
  { key: "admin.faqs", path: "/admin/site-content/faqs", portal: "admin", minRole: "staff", nav: false, status: "live", label: { en: "FAQs", si: "නිතර අසන ප්‍රශ්න" }, tables: ["faqs"] },
  { key: "admin.testimonials", path: "/admin/site-content/testimonials", portal: "admin", minRole: "staff", nav: false, status: "live", label: { en: "Testimonials", si: "සිසු අදහස්" }, tables: ["testimonials"] },
  { key: "admin.gallery", path: "/admin/site-content/gallery", portal: "admin", minRole: "staff", nav: false, status: "live", label: { en: "Gallery", si: "ඡායාරූප" }, tables: ["gallery_items"] },
  { key: "admin.messages", path: "/admin/messages", portal: "admin", minRole: "staff", nav: true, status: "live", label: { en: "Messages", si: "පණිවිඩ" }, tables: ["contact_messages"] },
  { key: "admin.notifications", path: "/admin/notifications", portal: "admin", minRole: "admin", nav: false, status: "live", label: { en: "Notifications", si: "දැනුම්දීම්" }, tables: ["notification_outbox"] },
  { key: "admin.feePlans", path: "/admin/fee-plans", portal: "admin", minRole: "admin", nav: true, status: "live", label: { en: "Fee plans", si: "ගාස්තු සැලසුම්" }, tables: ["fee_plans"] },
  { key: "admin.staff", path: "/admin/staff", portal: "admin", minRole: "admin", nav: true, status: "live", label: { en: "Staff & roles", si: "කාර්ය මණ්ඩලය" }, tables: ["profiles"] },
  { key: "admin.settings", path: "/admin/settings", portal: "admin", minRole: "admin", nav: true, status: "live", label: { en: "Settings", si: "සැකසුම්" }, tables: ["site_settings"] },
  { key: "admin.audit", path: "/admin/audit-log", portal: "admin", minRole: "admin", nav: true, status: "live", label: { en: "Audit log", si: "විගණන සටහන්" }, tables: ["audit_logs"] },
] as const satisfies readonly RouteDef[];

export type RouteKey = (typeof ROUTES)[number]["key"];

export function getRoute(key: RouteKey): RouteDef {
  const route = ROUTES.find((r) => r.key === key);
  if (!route) throw new Error(`Unknown route key: ${key}`);
  return route;
}

export function navRoutes(portal: Portal): RouteDef[] {
  return ROUTES.filter((r) => r.portal === portal && r.nav);
}

/** Public pages that belong in the sitemap (no auth screens, no dynamic segments). */
export function sitemapRoutes(): RouteDef[] {
  return ROUTES.filter(
    (r) => r.portal === "public" && !r.path.includes("[") && r.path !== "/login",
  );
}
