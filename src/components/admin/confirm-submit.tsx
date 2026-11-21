"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

import { useAdminTr } from "@/components/admin/locale-context";

/**
 * A named submit button (name/value reach the server action) that asks before submitting.
 * For actions that end or pause access, where a mis-click would affect a student.
 */
export function ConfirmSubmit({
  name,
  value,
  confirm,
  className,
  children,
}: {
  name: string;
  value: string;
  confirm: string;
  className?: string;
  children: ReactNode;
}) {
  const { pending } = useFormStatus();
  const tr = useAdminTr();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      aria-disabled={pending}
      className={className}
      onClick={(event) => {
        if (!window.confirm(tr(confirm))) event.preventDefault();
      }}
    >
      {typeof children === "string" ? tr(children) : children}
    </button>
  );
}
