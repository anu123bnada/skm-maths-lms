"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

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
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      aria-disabled={pending}
      className={className}
      onClick={(event) => {
        if (!window.confirm(confirm)) event.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
