// Sends this week's digest email to every clinic now.
//   npx tsx scripts/send-weekly-digest.ts
// The hosted app does the same via GET /api/cron/weekly-digest.

import { sendWeeklyDigests } from "../lib/digest";

sendWeeklyDigests()
  .then((result) => {
    console.log("Weekly digest run complete:", result);
    process.exit(result.failed > 0 ? 1 : 0);
  })
  .catch((err) => {
    console.error("Weekly digest run failed:", err);
    process.exit(1);
  });
