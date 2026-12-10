import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/session";
import { getUserWeeklyDigest, setUserWeeklyDigest } from "@/lib/models";

// Per-user opt in/out for the Monday digest email.
export async function GET(req: NextRequest) {
  const auth = getAuthenticatedUser(req);
  if (!auth) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  return NextResponse.json({ weeklyDigest: getUserWeeklyDigest(auth.user.id) });
}

export async function PATCH(req: NextRequest) {
  const auth = getAuthenticatedUser(req);
  if (!auth) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body.weeklyDigest !== "boolean") {
    return NextResponse.json({ error: "weeklyDigest must be true or false." }, { status: 400 });
  }
  setUserWeeklyDigest(auth.user.id, body.weeklyDigest);
  return NextResponse.json({ weeklyDigest: body.weeklyDigest });
}
