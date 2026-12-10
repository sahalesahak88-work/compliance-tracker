import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { sendWeeklyDigests } from "@/lib/digest";

// Called once a week (Monday morning) by the scheduler in
// .github/workflows/weekly-digest.yml, or any cron that can send
// `Authorization: Bearer $CRON_SECRET`.

function authorized(req: NextRequest, secret: string): boolean {
  const header = req.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET is not configured." }, { status: 503 });
  }
  if (!authorized(req, secret)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  try {
    const result = await sendWeeklyDigests();
    return NextResponse.json(result);
  } catch (err) {
    console.error("Weekly digest run failed:", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Digest failed." }, { status: 500 });
  }
}
