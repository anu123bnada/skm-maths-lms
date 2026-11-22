import { createClient } from "@supabase/supabase-js";
const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin;
if (!url.includes("guppmkgohsmzgcyefzti")) throw new Error("not staging");
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const { data } = await admin.from("profiles").select("id, full_name, role, created_at").ilike("full_name", "TEST %");
console.log(JSON.stringify(data));
