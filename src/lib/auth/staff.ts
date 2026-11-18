import "server-only";

import { createClient } from "@/lib/supabase/server";

import { isAppRole, type AppRole } from "./roles";

export type AccountRow = {
  id: string;
  fullName: string;
  email: string | null;
  role: AppRole;
  isActive: boolean;
};

type Row = { id: unknown; full_name: unknown; email: unknown; role: unknown; is_active: unknown };

function toAccount(row: Row): AccountRow | null {
  if (!isAppRole(row.role)) return null;
  return {
    id: String(row.id),
    fullName: typeof row.full_name === "string" ? row.full_name : "",
    email: typeof row.email === "string" ? row.email : null,
    role: row.role,
    isActive: row.is_active === true,
  };
}

/**
 * Accounts for the Staff & roles screen, read under RLS as the signed-in admin
 * (profiles_select_own_or_staff). Admins first, then staff, then by name.
 */
export async function listStaffScreen(): Promise<{
  staff: AccountRow[];
  deactivated: AccountRow[];
}> {
  const supabase = await createClient();
  const columns = "id, full_name, email, role, is_active";
  const [staff, deactivated] = await Promise.all([
    supabase
      .from("profiles")
      .select(columns)
      .in("role", ["staff", "admin"])
      .order("role", { ascending: false })
      .order("full_name"),
    supabase
      .from("profiles")
      .select(columns)
      .eq("is_active", false)
      .order("updated_at", { ascending: false })
      .limit(100),
  ]);
  if (staff.error || deactivated.error) {
    console.error("[staff] could not load accounts", staff.error?.code, deactivated.error?.code);
    throw new Error("Could not load staff accounts.");
  }
  const rows = (data: Row[] | null) =>
    (data ?? []).map(toAccount).filter((a): a is AccountRow => a !== null);
  return { staff: rows(staff.data), deactivated: rows(deactivated.data) };
}
