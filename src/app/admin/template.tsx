import type { ReactNode } from "react";

/**
 * A template (unlike a layout) is re-created on every navigation inside /admin, so the
 * entrance animation in admin-motion.css replays for each page. It adds no delay: the page
 * renders and streams as before; only its opacity and its blocks' position are animated.
 */
export default function AdminTemplate({ children }: { children: ReactNode }) {
  return <div className="adm-page">{children}</div>;
}
