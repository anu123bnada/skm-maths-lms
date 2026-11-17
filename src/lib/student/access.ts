/** Pure date helpers for enrolment access. Shared by server code and tests. */

/** Today's date in Sri Lanka, as YYYY-MM-DD (access expiry is a Sri Lankan calendar date). */
export function colomboToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(now);
}

/**
 * Does this enrolment currently give access to the class? (Paid content also
 * needs a paid or waived invoice for the month; that is checked in the database.)
 * The expiry date itself is the last day of access, matching the database check.
 */
export function isAccessCurrent(
  enrollment: { status: string; accessExpiresOn: string | null },
  today: string,
): boolean {
  return (
    enrollment.status === "active" &&
    (!enrollment.accessExpiresOn || enrollment.accessExpiresOn >= today)
  );
}
