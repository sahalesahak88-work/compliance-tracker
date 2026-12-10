import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";

// JWT signing secret. In production JWT_SECRET must be set to a long
// random value (e.g. `openssl rand -hex 32`); there is deliberately no
// fallback, so a missing secret fails loudly instead of silently
// signing sessions with a publicly known string. Outside production a
// fixed dev-only secret keeps `npm run dev` working with no setup.
//
// Resolved lazily (on first sign/verify) rather than at module load,
// because `next build` imports route modules with NODE_ENV=production
// and a module-level throw would break builds on machines that don't
// have the runtime secret.
const DEV_ONLY_SECRET = "dev-only-insecure-secret-do-not-use-in-production";
const MIN_SECRET_LENGTH = 32;
let cachedSecret: string | null = null;

function getJwtSecret(): string {
  if (cachedSecret) return cachedSecret;
  const fromEnv = process.env.JWT_SECRET;
  if (process.env.NODE_ENV === "production") {
    if (!fromEnv || fromEnv.length < MIN_SECRET_LENGTH) {
      throw new Error(
        `JWT_SECRET must be set to at least ${MIN_SECRET_LENGTH} characters in production.`
      );
    }
    cachedSecret = fromEnv;
  } else {
    cachedSecret = fromEnv || DEV_ONLY_SECRET;
  }
  return cachedSecret;
}

// Fail fast at server startup in production (see instrumentation.ts)
// instead of on the first login request.
export function assertAuthConfig(): void {
  getJwtSecret();
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hashed: string
): Promise<boolean> {
  return bcrypt.compare(password, hashed);
}

export const SESSION_COOKIE_NAME = "token";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

// Cookie attributes for the session cookie. httpOnly keeps it away
// from page scripts; sameSite=lax stops it riding along on cross-site
// POSTs (CSRF) while still allowing normal top-level navigation into
// the app from an email link; secure keeps it off plain HTTP in
// production (left off in dev so http://localhost still works).
export function sessionCookieOptions(maxAge: number = SESSION_MAX_AGE_SECONDS) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export interface SessionTokenPayload {
  clinicId: string;
  userId?: string;
  // users.sessionVersion at the time the token was issued. Missing on
  // tokens issued before this field existed; treated as 0.
  sv?: number;
}

export function createToken(clinicId: string, userId: string, sessionVersion: number = 0): string {
  return jwt.sign({ clinicId, userId, sv: sessionVersion }, getJwtSecret(), {
    algorithm: "HS256",
    expiresIn: SESSION_MAX_AGE_SECONDS,
  });
}

export function verifyToken(token: string): SessionTokenPayload | null {
  try {
    return jwt.verify(token, getJwtSecret(), { algorithms: ["HS256"] }) as SessionTokenPayload;
  } catch {
    return null;
  }
}

// Forgot-password tokens. The raw token goes in the emailed link and
// is never persisted; only its sha256 hash is stored (see the
// password_resets table in lib/db.ts), the same reason passwords are
// hashed rather than stored plain — a database leak alone shouldn't
// let anyone reset an account.
export function generateResetToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashResetToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
