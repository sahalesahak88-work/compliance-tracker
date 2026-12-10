import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "./auth";
import { getClinicById, getUserById, Clinic, User } from "./models";

// The single check every authenticated request goes through. A token
// is only accepted when:
//   - its signature and expiry are valid,
//   - it names a user (tokens from before multi-user have no userId
//     and must log in again),
//   - that user still exists (removed teammates are signed out at once),
//   - the user still belongs to the clinic the token was issued for,
//   - its session version matches the user's current one (a password
//     change or reset bumps it, ending every older session).
// Used by API routes (via the helpers below) and by server pages.
export function resolveSessionToken(
  token: string | undefined | null
): { user: User; clinic: Clinic } | null {
  if (!token) return null;

  const payload = verifyToken(token);
  if (!payload?.userId) return null;

  const user = getUserById(payload.userId);
  if (!user) return null;
  if (user.clinicId !== payload.clinicId) return null;
  if ((payload.sv ?? 0) !== (user.sessionVersion ?? 0)) return null;

  const clinic = getClinicById(user.clinicId);
  if (!clinic) return null;

  return { user, clinic };
}

// Returns the clinic for a valid session, or null. Clinic-scoped data
// (licenses, categories, etc.) is shared by every user at that clinic,
// so routes that only need "which clinic's data" use this. It still
// runs the full user check above, so a removed teammate or a session
// ended by a password reset gets nothing.
export function getAuthenticatedClinic(req: NextRequest): Clinic | null {
  return resolveSessionToken(req.cookies.get("token")?.value)?.clinic ?? null;
}

// Same as above, but also returns the specific logged-in user (and
// their role), for anything per-person: changing your own password,
// or team-management routes that check the caller's role.
export function getAuthenticatedUser(
  req: NextRequest
): { user: User; clinic: Clinic } | null {
  return resolveSessionToken(req.cookies.get("token")?.value);
}

// Best-effort actor info for history/audit logging — a thin wrapper
// around getAuthenticatedUser that returns just the {id, name} shape
// recordLicenseHistory wants, or null for an old pre-multi-user
// token. Never used for authorization (routes still call
// getAuthenticatedClinic for that, per the note above) — only to
// label who did something in a history entry when we can tell.
export function getRequestActor(req: NextRequest): { id: string; name: string } | null {
  const resolved = getAuthenticatedUser(req);
  return resolved ? { id: resolved.user.id, name: resolved.user.name } : null;
}

// For routes that change clinic records. Requires a real per-user
// session (not just a clinic), so every change is tied to a known
// teammate and their role can be checked. Pass `allow` to restrict
// the route further (e.g. canDeleteRecords). Returns either the
// resolved user + clinic or a ready-to-return error response.
export function requireUser(
  req: NextRequest,
  allow?: (role: User["role"]) => boolean
): { user: User; clinic: Clinic } | NextResponse {
  const resolved = getAuthenticatedUser(req);
  if (!resolved) {
    return NextResponse.json(
      { error: "Not authenticated. Please log in again." },
      { status: 401 }
    );
  }
  if (allow && !allow(resolved.user.role)) {
    return NextResponse.json(
      { error: "Only clinic owners and admins can do this." },
      { status: 403 }
    );
  }
  return resolved;
}
