import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/session";
import { getUserById, updateUserPassword } from "@/lib/models";
import {
  hashPassword,
  verifyPassword,
  createToken,
  sessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  const session = getAuthenticatedUser(req);
  if (!session) {
    return NextResponse.json(
      { error: "Not authenticated. If you haven't logged in since this update, please log in again." },
      { status: 401 }
    );
  }
  const { user } = session;

  const body = await req.json();
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

  if (!currentPassword || !newPassword) {
    return NextResponse.json(
      { error: "Current and new password are both required." },
      { status: 400 }
    );
  }
  if (newPassword.length < 8) {
    return NextResponse.json(
      { error: "New password must be at least 8 characters." },
      { status: 400 }
    );
  }

  const valid = await verifyPassword(currentPassword, user.password);
  if (!valid) {
    return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
  }

  const hashed = await hashPassword(newPassword);
  // Bumps the user's session version, which signs out every other
  // device. This browser gets a fresh token so it stays logged in.
  updateUserPassword(user.id, hashed);
  const updated = getUserById(user.id);

  const response = NextResponse.json({ ok: true });
  if (updated) {
    response.cookies.set(
      SESSION_COOKIE_NAME,
      createToken(updated.clinicId, updated.id, updated.sessionVersion),
      sessionCookieOptions()
    );
  }
  return response;
}
