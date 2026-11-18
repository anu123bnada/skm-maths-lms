import type { Metadata } from "next";

import { ActionForm, Field, Select, SubmitButton } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Panel, StatusBadge } from "@/components/admin/ui";
import { getI18n } from "@/i18n/server";
import { requireAdmin } from "@/lib/auth/session";
import { listStaffScreen, type AccountRow } from "@/lib/auth/staff";
import { GRANTABLE_ROLES } from "@/lib/auth/staff-rules";

import { changeRole, grantAccess, setActive } from "./actions";

export const metadata: Metadata = { title: "Staff & roles" };

type StaffStrings = Awaited<ReturnType<typeof getI18n>>["t"]["auth"]["staff"];

function AccountLine({ account, s, meId }: { account: AccountRow; s: StaffStrings; meId: string }) {
  return (
    <div className="min-w-0">
      <p className="font-semibold break-words">
        {account.fullName || account.email || account.id}{" "}
        <StatusBadge
          status={account.role === "admin" ? "live" : "new"}
          label={s.roles[account.role]}
        />{" "}
        {!account.isActive && <StatusBadge status="inactive" label={s.inactive} />}
        {account.id === meId && <StatusBadge status="draft" label={s.you} />}
      </p>
      {account.email && (
        <p className="text-muted-foreground mt-0.5 text-sm break-all">{account.email}</p>
      )}
    </div>
  );
}

export default async function StaffPage() {
  const me = await requireAdmin();
  const [{ t }, accounts] = await Promise.all([getI18n(), listStaffScreen()]);
  const s = t.auth.staff;
  const roleOptions = (["staff", "admin", "student"] as const).map((r) => ({
    value: r,
    label: s.roles[r],
  }));

  return (
    <div className="space-y-6">
      <AdminHeader title={s.title} description={s.lead} />

      <Panel title={s.listTitle}>
        {accounts.staff.length === 0 ? (
          <EmptyNote>{s.listEmpty}</EmptyNote>
        ) : (
          <ul className="space-y-3">
            {accounts.staff.map((account) => (
              <li key={account.id} className="rounded-xl border p-4">
                <AccountLine account={account} s={s} meId={me.id} />
                {account.id === me.id ? (
                  <p className="text-muted-foreground mt-3 text-sm">{s.selfNote}</p>
                ) : (
                  <div className="mt-3 flex flex-wrap items-end gap-3">
                    <ActionForm action={changeRole} compact>
                      <input type="hidden" name="id" value={account.id} />
                      <Select
                        name="role"
                        label={s.changeRole}
                        defaultValue={account.role}
                        options={roleOptions}
                      />
                      <SubmitButton size="sm" variant="outline">
                        {s.saveRole}
                      </SubmitButton>
                    </ActionForm>
                    <ActionForm action={setActive} compact>
                      <input type="hidden" name="id" value={account.id} />
                      <input
                        type="hidden"
                        name="active"
                        value={account.isActive ? "false" : "true"}
                      />
                      <SubmitButton
                        size="sm"
                        variant={account.isActive ? "ghost" : "outline"}
                        confirm={account.isActive ? `${s.deactivate}?` : undefined}
                      >
                        {account.isActive ? s.deactivate : s.reactivate}
                      </SubmitButton>
                    </ActionForm>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={s.addTitle} description={s.addLead}>
        <ActionForm action={grantAccess}>
          <div className="grid gap-5 sm:grid-cols-[1fr_12rem]">
            <Field name="email" label={s.email} type="email" required autoComplete="off" />
            <Select
              name="role"
              label={s.role}
              required
              defaultValue="staff"
              options={GRANTABLE_ROLES.map((r) => ({ value: r, label: s.roles[r] }))}
            />
          </div>
          <SubmitButton>{s.add}</SubmitButton>
        </ActionForm>
      </Panel>

      <Panel title={s.inactiveTitle} description={s.inactiveLead}>
        {accounts.deactivated.length === 0 ? (
          <EmptyNote>{s.inactiveEmpty}</EmptyNote>
        ) : (
          <ul className="space-y-3">
            {accounts.deactivated.map((account) => (
              <li
                key={account.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
              >
                <AccountLine account={account} s={s} meId={me.id} />
                <ActionForm action={setActive} compact>
                  <input type="hidden" name="id" value={account.id} />
                  <input type="hidden" name="active" value="true" />
                  <SubmitButton size="sm" variant="outline">
                    {s.reactivate}
                  </SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
