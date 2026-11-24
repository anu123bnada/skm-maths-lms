import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

import type { Channel } from "@/lib/notify/providers";

/**
 * Records, per guardian and channel, whether the guardian agreed to receive notifications
 * (table guardian_notification_prefs, server-only). Called only from a staff-checked action. A
 * channel with no row counts as NOT consented. Staff record what the guardian told them; the
 * time and the staff member are stored.
 */
export async function recordGuardianConsent(input: {
  studentId: string;
  guardianId: string;
  channels: Record<Channel, boolean>;
  staffId: string;
}): Promise<{ ok: boolean }> {
  const db = createAdminClient();
  const guardian = await db
    .from("guardians")
    .select("id")
    .eq("id", input.guardianId)
    .eq("student_id", input.studentId)
    .maybeSingle();
  if (!guardian.data) return { ok: false };

  const now = new Date().toISOString();
  const rows = (Object.keys(input.channels) as Channel[]).map((channel) => ({
    guardian_id: input.guardianId,
    channel,
    consented: input.channels[channel],
    consented_at: input.channels[channel] ? now : null,
    recorded_by: input.staffId,
  }));
  const { error } = await db
    .from("guardian_notification_prefs")
    .upsert(rows, { onConflict: "guardian_id,channel" });
  return { ok: !error };
}
