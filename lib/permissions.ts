// Role rules for clinic records. Plain data with no server imports,
// so client components can use it to hide controls the server would
// refuse anyway (the server check is the real enforcement).
//
// - Every signed-in teammate can add, edit and renew items: that's
//   the day-to-day work and every change is recorded in history.
// - Only owners and admins can permanently delete items or
//   categories, since a delete can't be undone or audited afterward.
import type { UserRole } from "./db";

export function canDeleteRecords(role: UserRole | string | null | undefined): boolean {
  return role === "owner" || role === "admin";
}
