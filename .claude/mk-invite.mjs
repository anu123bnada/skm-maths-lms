// Staging-only: creates one synthetic unclaimed student (through the real RPC, as a temporary
// TEST staff user) and an invitation row, then prints the claim link.
import { createClient } from "@supabase/supabase-js";
import { createHash, randomBytes } from "node:crypto";
const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin;
if (!url.includes("guppmkgohsmzgcyefzti")) throw new Error("not staging");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, opts);
const stamp = Date.now();
const staffEmail = `test-staff-b-${stamp}@example.test`;
const staffPw = "Tst-" + Math.random().toString(36).slice(2, 12) + "!1";
const staff = await admin.auth.admin.createUser({ email: staffEmail, password: staffPw, email_confirm: true, user_metadata: { full_name: "TEST Staff B" } });
await admin.from("profiles").update({ role: "staff" }).eq("id", staff.data.user.id);
const sc = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, opts);
await sc.auth.signInWithPassword({ email: staffEmail, password: staffPw });
const grade = (await admin.from("grades").select("id").eq("level", 10).single()).data.id;
const year = (await admin.from("academic_years").select("id").limit(1).single()).data.id;
const created = await sc.rpc("admin_create_student", { p_full_name: `TEST Browser Child ${stamp}`, p_admission_no: `TEST-B-${stamp}`, p_grade_id: grade, p_academic_year_id: year, p_school: null, p_student_phone: null, p_guardian_name: "TEST Guardian", p_guardian_relationship: "mother", p_guardian_phone: "0770123456", p_guardian_whatsapp: null, p_guardian_email: null, p_confirm_possible_duplicate: true });
const id = created.data;
const g = await admin.from("guardians").select("id").eq("student_id", id).single();
const token = randomBytes(32).toString("base64url");
await admin.from("student_claims").insert({ student_id: id, guardian_id: g.data.id, token_hash: createHash("sha256").update(`claim-token:${token}`).digest("hex"), expires_at: new Date(Date.now() + 7 * 86400000).toISOString() });
console.log(JSON.stringify({ id, staffId: staff.data.user.id, link: `http://localhost:3011/claim/${token}`, email: `test-browser-${stamp}@example.test` }));
