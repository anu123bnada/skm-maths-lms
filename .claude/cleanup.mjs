// Staging-only cleanup of the synthetic browser-test records created by mk-invite.mjs.
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin;
if (!url.includes("guppmkgohsmzgcyefzti")) throw new Error("not staging");
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const { id, staffId } = JSON.parse(readFileSync(".claude/invite.json", "utf8"));
await admin.from("notification_outbox").delete().eq("student_id", id);
await admin.auth.admin.deleteUser(id); // claimed: the login owns the profile, so this removes the student too
await admin.from("profiles").delete().eq("id", id);
await admin.auth.admin.deleteUser(staffId);
const left = await admin.from("profiles").select("id", { count: "exact", head: true }).ilike("full_name", "TEST %");
console.log("leftover TEST profiles:", left.count);
