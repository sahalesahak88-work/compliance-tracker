// Sends due renewal reminders (90/60/30/7 days before expiry, plus a
// one-time notice once expired) to everyone at each clinic.
//
// The hosted app does this daily via GET /api/cron/reminders (see
// README). This script is the same run from the command line, for a
// self-hosted server cron, e.g.:
//
//   0 8 * * * cd /path/to/app && npx tsx scripts/send-reminders.ts
//
// Requires RESEND_API_KEY (and REMINDER_FROM_EMAIL) in your environment.

import { createResendSender, runReminders } from "../lib/reminders";

async function main() {
  const send = await createResendSender();
  const result = await runReminders(send);

  for (const s of result.sent) {
    console.log(`Sent ${s.tier} reminder for license ${s.licenseId} to ${s.recipients} recipient(s)`);
  }
  for (const f of result.failed) {
    console.error(`Failed ${f.tier} reminder for license ${f.licenseId}: ${f.error}`);
  }
  console.log(
    `Reminder run for ${result.today} complete: ${result.sent.length} sent, ${result.failed.length} failed.`
  );
  return result.failed.length > 0 ? 1 : 0;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error("Reminder run failed:", err);
    process.exit(1);
  });
