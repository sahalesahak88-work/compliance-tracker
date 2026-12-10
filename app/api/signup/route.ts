import { AUTHORITY_VALUES } from "@/lib/authorities";
import { NextRequest, NextResponse } from "next/server";
import { createClinic, createUser, getClinicByEmail, getUserByEmail } from "@/lib/models";
import {
  hashPassword,
  createToken,
  sessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { getClientIp, hitRateLimit, tooManyRequests } from "@/lib/rateLimit";

// Limits account creation per client IP so the endpoint can't be used
// to mass-create clinics or to probe which emails are registered.
const MAX_SIGNUPS_PER_IP = 5;
const WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MIN_PASSWORD_LENGTH = 8;

export async function POST(req: NextRequest) {
  const limit = hitRateLimit(`signup:ip:${getClientIp(req)}`, MAX_SIGNUPS_PER_IP, WINDOW_MS);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSeconds);

  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const authority = typeof body.authority === "string" ? body.authority : "";
  // Emails are stored lowercase so login and duplicate checks don't
  // depend on how the address was typed.
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!name || !authority || !email || !password) {
    return NextResponse.json(
      { error: "All fields are required." },
      { status: 400 }
    );
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` },
      { status: 400 }
    );
  }

  if (!AUTHORITY_VALUES.includes(authority)) {
    return NextResponse.json({ error: "Unrecognized authority." }, { status: 400 });
  }

  // Check both tables: clinics.email is kept as a legacy mirror of
  // the owner's email (see lib/db.ts multi-user migration note), and
  // users.email is the real, authoritative login identity going
  // forward. Either one already existing means this email is taken.
  const existingClinic = getClinicByEmail(email);
  const existingUser = getUserByEmail(email);
  if (existingClinic || existingUser) {
    return NextResponse.json(
      { error: "An account with this email already exists." },
      { status: 409 }
    );
  }

  const hashedPassword = await hashPassword(password);

  const clinic = createClinic({ name, authority, email, hashedPassword });
  // The person who signs up becomes the clinic's first user, as
  // "owner" — they can invite teammates afterward from Settings.
  const user = createUser({
    clinicId: clinic.id,
    name,
    email,
    hashedPassword,
    role: "owner",
  });
  const token = createToken(clinic.id, user.id, user.sessionVersion ?? 0);

  const response = NextResponse.json({
    id: clinic.id,
    name: clinic.name,
    email: user.email,
  });
  response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
  return response;
}
