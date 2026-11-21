import type { CSSProperties } from "react";

/**
 * A real count, animated in CSS only (see .adm-count in src/app/admin/admin-motion.css).
 * The true value is always in the DOM as text and is what assistive technology reads; the
 * animation only changes how the same number appears. Where the browser cannot animate it,
 * or the visitor prefers reduced motion, the plain number is shown. Non-integers and
 * non-finite values are shown as they are, never animated.
 */
export function CountUp({ value }: { value: number }) {
  if (!Number.isInteger(value) || value < 0 || value > 1_000_000) {
    return <span className="tabular">{value}</span>;
  }
  return (
    <span
      className="adm-count tabular"
      style={{ "--to": value } as CSSProperties}
      data-value={value}
    >
      <span className="adm-count-real">{value}</span>
    </span>
  );
}
