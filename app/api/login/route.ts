import { NextRequest, NextResponse } from "next/server";
import { getUserByEmail, getClinicById } from "@/lib/models";
import {
  verifyPassword,
  createToken,
  sessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { getClientIp, hitRateLimit, resetRateLimit, tooManyRequests } from "@/lib/rateLimit";

// Brute-force protection. Per-account limit stops password guessing
// against one email; the per-IP limit stops one client spraying many
// emails. Both windows are 15 minutes.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_PER_EMAIL = 5;
const MAX_ATTEMPTS_PER_IP = 30;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 }
    );
  }

  const ipLimit = hitRateLimit(`login:ip:${getClientIp(req)}`, MAX_ATTEMPTS_PER_IP, WINDOW_MS);
  if (!ipLimit.ok) return tooManyRequests(ipLimit.retryAfterSeconds);

  const emailKey = `login:email:${email.toLowerCase()}`;
  const emailLimit = hitRateLimit(emailKey, MAX_ATTEMPTS_PER_EMAIL, WINDOW_MS);
  if (!emailLimit.ok) return tooManyRequests(emailLimit.retryAfterSeconds);

  // users is the authoritative login table now (multi-user) — every
  // clinic, including ones that existed before this change, has a
  // matching "owner" user backfilled automatically. See the
  // migration note at the top of lib/db.ts.
  const user = getUserByEmail(email);
  if (!user) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }

  const valid = await verifyPassword(password, user.password);
  if (!valid) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }

  const clinic = getClinicById(user.clinicId);
  if (!clinic) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }

  resetRateLimit(emailKey);

  const token = createToken(clinic.id, user.id, user.sessionVersion ?? 0);
  const response = NextResponse.json({
    id: clinic.id,
    name: clinic.name,
    email: user.email,
  });
  response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
  return response;
}
