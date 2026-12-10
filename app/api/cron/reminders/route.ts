import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createResendSender, runReminders } from "@/lib/reminders";

// Daily renewal reminder run. Call it once a day from any scheduler
// (see .github/workflows/reminders.yml, or a server cron with curl):
//
//   curl -H "Authorization: Bearer $CRON_SECRET" https://your-app/api/cron/reminders
//
// Safe to call more than once a day: each reminder tier is sent at
// most once per license, so extra calls just send nothing.

function isAuthorized(req: NextRequest, secret: string): boolean {
  const header = req.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  // Refuse to run without a secret rather than leaving an open
  // endpoint anyone could hit to trigger emails.
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET is not configured." }, { status: 503 });
  }
  if (!isAuthorized(req, secret)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let send;
  try {
    send = await createResendSender();
  } catch (err) {
    console.error("Reminder run not started:", err);
    return NextResponse.json({ error: "Email sending is not configured." }, { status: 503 });
  }

  const result = await runReminders(send);
  for (const f of result.failed) {
    console.error(`Reminder failed for license ${f.licenseId} (${f.tier}): ${f.error}`);
  }

  return NextResponse.json(
    {
      today: result.today,
      sent: result.sent.length,
      failed: result.failed.length,
      skippedNoRecipients: result.skippedNoRecipients,
    },
    // Partial failures return 500 so the scheduler shows the run as failed.
    { status: result.failed.length > 0 ? 500 : 200 }
  );
}
