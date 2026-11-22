// Staging-only API end-to-end of the identity design against the REAL Supabase Auth + PostgREST.
// Synthetic TEST data; everything created is removed at the end.
import { createClient } from "@supabase/supabase-js";
const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin;
if (!url.includes("guppmkgohsmzgcyefzti")) throw new Error("not staging, refusing");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, opts);
const out = [];
const log = (step, ok, detail = "") => out.push({ step, ok, detail });
const stamp = Date.now();
const pw = (n) => "Tst-" + Math.random().toString(36).slice(2, 12) + "!" + n;
const cleanup = { authIds: [], profileIds: [] };
let sid = null;

try {
  const staffEmail = `test-staff-${stamp}@example.test`;
  const staffPw = pw(8);
  const staff = await admin.auth.admin.createUser({
    email: staffEmail,
    password: staffPw,
    email_confirm: true,
    user_metadata: { full_name: "TEST Staff" },
  });
  cleanup.authIds.push(staff.data.user.id);
  await admin.from("profiles").update({ role: "staff" }).eq("id", staff.data.user.id);
  const staffClient = createClient(url, pub, opts);
  const si = await staffClient.auth.signInWithPassword({ email: staffEmail, password: staffPw });
  log("staff signs in (real Auth)", !si.error, si.error?.message);

  const grade = (await admin.from("grades").select("id").eq("level", 10).single()).data.id;
  const year = (await admin.from("academic_years").select("id").limit(1).single()).data.id;
  const phone = "0770000" + String(stamp).slice(-3);
  const args = (name, adm, confirm) => ({
    p_full_name: name,
    p_admission_no: adm,
    p_grade_id: grade,
    p_academic_year_id: year,
    p_school: "TEST School",
    p_student_phone: null,
    p_guardian_name: "TEST Guardian",
    p_guardian_relationship: "mother",
    p_guardian_phone: phone,
    p_guardian_whatsapp: null,
    p_guardian_email: null,
    p_confirm_possible_duplicate: confirm,
  });

  const created = await staffClient.rpc(
    "admin_create_student",
    args(`TEST Child ${stamp}`, `TEST-${stamp}`, false),
  );
  sid = created.data;
  log(
    "1 staff creates a student with no email, phone login or Gmail",
    Boolean(sid) && !created.error,
    created.error?.message,
  );
  if (sid) cleanup.profileIds.push(sid);
  const existing = await admin.auth.admin.getUserById(sid);
  log("2 no auth user exists for the new student", !existing.data?.user);

  const klass = (await admin.from("classes").select("id").limit(1).maybeSingle()).data?.id;
  let seeded = false;
  if (klass) {
    const r = await admin
      .from("results")
      .insert({
        student_id: sid,
        class_id: klass,
        exam_kind: "monthly_paper",
        title: `TEST Weekly ${stamp}`,
        exam_date: "2026-11-15",
        marks: 17,
        max_marks: 20,
        is_published: true,
      });
    seeded = !r.error;
    log("3 marks stored against the permanent student id", seeded, r.error?.message);
  } else
    log(
      "3 marks stored against the permanent student id",
      false,
      "no class on staging to attach marks to",
    );

  const dup = await staffClient.rpc(
    "admin_create_student",
    args(`test child ${stamp}`, null, false),
  );
  log(
    "4 a likely duplicate is refused",
    /possible_duplicate/.test(dup.error?.message ?? ""),
    dup.error?.message,
  );

  const b = await admin.rpc("begin_student_claim", { p_student_id: sid });
  log("5 claim started (service role)", !b.error, b.error?.message);
  const again = await admin.rpc("begin_student_claim", { p_student_id: sid });
  log(
    "6 a second claim attempt is refused",
    /claim_not_available/.test(again.error?.message ?? ""),
    again.error?.message,
  );
  const asStaff = await staffClient.rpc("complete_student_claim", { p_student_id: sid });
  log("7 staff cannot complete a claim", Boolean(asStaff.error), asStaff.error?.message);

  const childEmail = `test-child-${stamp}@example.test`;
  const childPw = pw(7);
  const login = await admin.auth.admin.createUser({
    id: sid,
    email: childEmail,
    password: childPw,
    email_confirm: true,
    user_metadata: { full_name: `TEST Child ${stamp}` },
  });
  log(
    "8 the login is created with the SAME id",
    login.data?.user?.id === sid,
    login.error?.message,
  );
  if (login.data?.user) cleanup.authIds.push(sid);
  const prof = await admin.from("profiles").select("id, full_name").eq("id", sid);
  log(
    "9 still exactly one profile for the student",
    prof.data?.length === 1 && prof.data[0].full_name === `TEST Child ${stamp}`,
    JSON.stringify(prof.data),
  );
  const done = await admin.rpc("complete_student_claim", { p_student_id: sid });
  log("10 claim completed", !done.error, done.error?.message);

  const childClient = createClient(url, pub, opts);
  const cs = await childClient.auth.signInWithPassword({ email: childEmail, password: childPw });
  log(
    "11 the student signs in with email + password (no Google)",
    !cs.error && cs.data.user?.id === sid,
    cs.error?.message,
  );
  const me = await childClient
    .from("students")
    .select("id, claim_status, admission_no")
    .eq("id", sid)
    .maybeSingle();
  log(
    "12 the student sees the SAME record, now claimed",
    me.data?.id === sid && me.data?.claim_status === "claimed",
    JSON.stringify(me.data),
  );
  if (seeded) {
    const mine = await childClient.from("results").select("title, marks").eq("student_id", sid);
    log(
      "13 the student sees the earlier published marks",
      mine.data?.length === 1 && Number(mine.data[0].marks) === 17,
      JSON.stringify(mine.data),
    );
  }
  const dupCount = await admin
    .from("students")
    .select("id", { count: "exact", head: true })
    .eq("admission_no", `TEST-${stamp}`);
  log("14 no duplicate student record", dupCount.count === 1, String(dupCount.count));

  const otherEmail = `test-other-${stamp}@example.test`;
  const otherPw = pw(5);
  const other = await admin.auth.admin.createUser({
    email: otherEmail,
    password: otherPw,
    email_confirm: true,
    user_metadata: { full_name: "TEST Other" },
  });
  cleanup.authIds.push(other.data.user.id);
  const oc = createClient(url, pub, opts);
  await oc.auth.signInWithPassword({ email: otherEmail, password: otherPw });
  const peek = await oc.from("students").select("id").eq("id", sid);
  const peekR = await oc.from("results").select("id").eq("student_id", sid);
  log(
    "15 another signed-in user cannot read this student or their marks",
    (peek.data ?? []).length === 0 && (peekR.data ?? []).length === 0,
  );
} catch (e) {
  log("script error", false, String(e).slice(0, 200));
} finally {
  if (sid) await admin.from("results").delete().eq("student_id", sid);
  for (const id of cleanup.authIds) await admin.auth.admin.deleteUser(id);
  for (const id of cleanup.profileIds) await admin.from("profiles").delete().eq("id", id);
  const left = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .ilike("full_name", "TEST Child %")
    .gte("created_at", new Date(stamp - 60000).toISOString());
  out.push({
    step: "cleanup: no leftover TEST child profiles from this run",
    ok: (left.count ?? 0) === 0,
    detail: String(left.count),
  });
}
console.log(
  out
    .map((o) => `${o.ok ? "PASS" : "FAIL"}  ${o.step}${o.ok ? "" : "  -> " + o.detail}`)
    .join("\n"),
);
