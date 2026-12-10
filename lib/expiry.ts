// Expiry status logic shared by the dashboard list.
//
// Kept free of React and node:sqlite imports so it can be unit tested
// and used from client components. `now` is injectable for tests;
// callers in the app use the default (the current time).

export type Risk = "critical" | "warning" | "good";

export interface ExpiryStatus {
  label: string;
  daysLeft: number;
  risk: Risk;
}

const DAY_MS = 1000 * 60 * 60 * 24;

// Whole days from `now` until `expiryDate`, rounded up, so anything
// expiring later today counts as 1 day left and anything already
// past is negative.
export function daysUntil(expiryDate: string, now: Date = new Date()): number {
  const expiry = new Date(expiryDate);
  return Math.ceil((expiry.getTime() - now.getTime()) / DAY_MS);
}

// Red at 30 days or less (and once expired), amber up to 90 days,
// green beyond that.
export function getExpiryStatus(expiryDate: string, now: Date = new Date()): ExpiryStatus {
  const daysLeft = daysUntil(expiryDate, now);

  if (daysLeft < 0) {
    return { label: "Expired", daysLeft, risk: "critical" };
  }
  if (daysLeft <= 30) {
    return { label: `${daysLeft} days left`, daysLeft, risk: "critical" };
  }
  if (daysLeft <= 90) {
    return { label: `${daysLeft} days left`, daysLeft, risk: "warning" };
  }
  return { label: `${daysLeft} days left`, daysLeft, risk: "good" };
}
