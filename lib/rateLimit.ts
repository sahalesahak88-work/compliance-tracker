import { NextRequest, NextResponse } from "next/server";

// Small fixed-window rate limiter for auth endpoints (login,
// forgot-password). State lives in this server process's memory,
// which matches how the app runs today: one Node process with a local
// SQLite file. If the app is ever scaled to several instances, move
// this to a shared store (e.g. a SQLite table or Redis) so limits are
// enforced across all of them.

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
let lastSweep = 0;

function sweep(now: number) {
  // Drop expired buckets at most once a minute so the map can't grow
  // without bound from one-off keys.
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export interface RateLimitResult {
  ok: boolean;
  retryAfterSeconds: number;
}

// Counts one attempt against `key`. Returns ok=false once more than
// `limit` attempts have been made inside the current window.
export function hitRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  sweep(now);

  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count += 1;

  return {
    ok: bucket.count <= limit,
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}

// Clears a key, e.g. after a successful login so a user who mistyped
// their password a few times isn't left near the limit.
export function resetRateLimit(key: string): void {
  buckets.delete(key);
}

// Best-effort client IP. The app runs behind one trusted proxy
// (Railway's edge), which appends the address it saw to
// x-forwarded-for. Earlier entries come from the client itself and can
// be spoofed to dodge rate limits, so only the last hop is trusted.
// Falls back to x-real-ip, then a shared "unknown" bucket (local dev).
export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded.split(",").map((h) => h.trim()).filter(Boolean);
    const last = hops[hops.length - 1];
    if (last) return last;
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

export function tooManyRequests(retryAfterSeconds: number): NextResponse {
  const minutes = Math.ceil(retryAfterSeconds / 60);
  return NextResponse.json(
    {
      error: `Too many attempts. Please try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
    },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
  );
}
