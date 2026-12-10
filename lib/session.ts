import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "./auth";
import { getClinicById, getUserById, Clinic, User } from "./models";

// Reads the "token" cookie from the request, verifies it, and returns
// the associated clinic — or null if not authenticated. Clinic-scoped
// data (licenses, categories, etc.) is shared by every user at that
// clinic, so routes that only need "which clinic's data" keep using
// this — unaffected by which teammate is actually logged in.
export function getAuthenticatedClinic(req: NextRequest): Clinic | null {
  const token = req.cookies.get("token")?.value;
  if (!token) return null;

  const payload = verifyToken(token);
  if (!payload) return null;

  const clinic = getClinicById(payload.clinicId);
  return clinic ?? null;
}

// Same as above, but also resolves the specific logged-in user (and
// their role) — needed for anything that's per-person rather than
// per-clinic: changing your own password, or team-management routes
// that need to check the caller's role. Returns null for tokens
// issued before the multi-user migration (no userId in the payload)
// — those users just need to log in again to pick up a real session.
export function getAuthenticatedUser(
  req: NextRequest
): { user: User; clinic: Clinic } | null {
  const token = req.cookies.get("token")?.value;
  if (!token) return null;

  const payload = verifyToken(token);
  if (!payload?.userId) return null;

  const user = getUserById(payload.userId);
  if (!user) return null;

  const clinic = getClinicById(user.clinicId);
  if (!clinic) return null;

  return { user, clinic };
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
