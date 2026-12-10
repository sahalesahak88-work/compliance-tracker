# Compliance Tracker (MVP)

License & certificate expiry tracking for UAE healthcare SMEs — clinics,
diagnostic centers, and distributors.

## What it does
- Clinic signup/login (DHA/MOH/DOH)
- Add licenses/certificates with expiry dates
- Dashboard with color-coded status (red ≤30 days, yellow 31–90, green 90+)
- Delete licenses
- Email reminders to the whole clinic team at 90/60/30/7 days before expiry,
  plus a one-time notice once a license has expired (daily cron route)

## Getting started

```bash
npm install
npm run dev
```

Visit http://localhost:3000 — you'll be redirected to sign up.

## Tech stack
- Next.js 16 (App Router) + TypeScript + Tailwind CSS
- Node's built-in SQLite module (`node:sqlite`) — no native compilation
  or extra install needed, unlike `better-sqlite3` (works on Node 22.5+;
  it's marked experimental by Node but stable enough for this)
- bcryptjs + JWT for auth (cookie-based sessions)
- Resend for reminder emails
- Gemini API for document auto-extraction

## Setting up document auto-extraction (upload a license, auto-fill the form)
Scanning is off by default because uploads can contain personal data. See
[docs/privacy-and-hosting.md](docs/privacy-and-hosting.md).
1. Create a Gemini API key in a Google Cloud project with billing enabled
   (paid tier: Google does not train on the data).
2. Add to your `.env` file:
   ```
   SCAN_PROVIDER=gemini
   GEMINI_API_KEY=your_key_here
   GEMINI_PAID_TIER=true
   ```
3. An owner or admin turns on "Allow document scanning" in Settings.
4. On the dashboard, use "Upload to auto-fill". A notice warns not to upload
   Emirates ID, passport or patient details. Always double-check the
   extracted values before saving.

Note: Gemini's free tier has rate limits (fine for testing and small
pilots, not meant for many customers at once) — see Google's current
free-tier limits before relying on it for a live product.

## Setting up reminder emails
1. Create a free account at resend.com and get an API key
2. Add a `.env` file in the project root:
   ```
   RESEND_API_KEY=your_key_here
   REMINDER_FROM_EMAIL=reminders@yourdomain.com
   JWT_SECRET=some_long_random_string
   CRON_SECRET=another_long_random_string
   APP_URL=https://your-app.example.com   # used for links in emails
   ```
3. Call the reminder endpoint once a day:
   ```
   curl -H "Authorization: Bearer $CRON_SECRET" https://your-app.example.com/api/cron/reminders
   ```
   The repo includes a GitHub Actions workflow
   (`.github/workflows/reminders.yml`) that does this at 08:00 UAE time.
   Add `APP_URL` and `CRON_SECRET` as repository secrets to turn it on.
   On a self-hosted server you can instead run
   `npx tsx scripts/send-reminders.ts` from cron.

How reminders behave:
- Sent to the clinic's signup email and every team member.
- One email per tier (90, 60, 30, 7 days), and only the tier that applies
  today: a license added with 50 days left gets one "expires in 50 days"
  email, not the 90 and 60 day ones.
- One "expired" notice after the expiry date passes.
- Renewing a license or changing its expiry date restarts the countdown.
- Running the endpoint more than once a day is safe; nothing is sent twice.
- Days are counted in UAE time; set `REMINDER_TIME_ZONE` to change it.

## License documents
Each item's page has a **Documents** section: upload the license PDF, payment
receipts or approval letters (PDF/JPG/PNG/WEBP, up to 10MB). A document you
scan with "Upload to auto-fill" is saved to the new item automatically.
Files are stored on disk under `UPLOAD_DIR` (default `./uploads`, gitignored),
one folder per clinic. For a serverless host, swap `lib/storage.ts` for
S3/Blob storage.

## Renewal progress
Start a renewal from an item's page (or by ticking its checklist on the
dashboard) and move it through Preparing → Submitted → Paid → Approved →
Renewed. Checklist ticks, application number, fee and notes are saved for
the whole team; entering the new expiry date completes it and resets
reminders. Every step is logged in the item's history.

## Weekly digest email
Every Monday each team member gets one email listing expired items, items
due in the next 90 days and each renewal's stage (opt out under Settings →
Notifications, which also has a preview link).
- Set `RESEND_API_KEY`, `REMINDER_FROM_EMAIL`, `CRON_SECRET` and `APP_URL`
  (used for links in the email) on the app.
- `.github/workflows/weekly-digest.yml` calls `GET /api/cron/weekly-digest`
  with `Authorization: Bearer $CRON_SECRET` at 08:00 GST on Mondays. Add repo
  secrets `APP_URL` and `CRON_SECRET` to enable it.
- Or run `npx tsx scripts/send-weekly-digest.ts` from any cron.

## Moving to production
- Swap `better-sqlite3` for Postgres (e.g. Vercel Postgres or Supabase) once
  you need a hosted DB or multiple concurrent writers
- Set `JWT_SECRET` to a random value of at least 32 characters
  (`openssl rand -hex 32`). In production the server refuses to start
  without it; in local dev a built-in dev-only secret is used.
- Login and forgot-password are rate-limited in memory per server
  process. If you run more than one instance, move the limiter in
  `lib/rateLimit.ts` to a shared store.
- Review data handling against DHA/MOH/DOH requirements before onboarding
  real clinic data — this MVP is a starting point, not a certified system

## Next features to consider
- Equipment maintenance logs
- Insurance claim document generation
- Multi-user accounts per clinic (admin + staff roles)

## Try it in the browser (GitHub Codespaces)
No local setup needed: on GitHub choose **Code → Codespaces → Create codespace
on this branch**. It installs dependencies, creates a demo clinic with sample
licenses, and starts the app on port 3000 (opens automatically; otherwise use
the Ports tab). Login: `demo@example.com` / `demo1234`.

## Hosting on Railway

The app keeps its SQLite database and uploaded files on disk, so it needs
one server with a persistent volume (not a serverless host).

1. New project from this GitHub repo. `railway.json` sets the build and start commands.
2. Add a volume mounted at `/data`.
3. Set variables: `DB_PATH=/data/app.db`, `UPLOAD_DIR=/data/uploads`,
   `JWT_SECRET`, `CRON_SECRET`, `APP_URL` (the public URL, no trailing slash),
   `RESEND_API_KEY`, `REMINDER_FROM_EMAIL`, and optionally `GEMINI_API_KEY`.
4. Add `APP_URL` and `CRON_SECRET` as GitHub Actions secrets so the reminder and digest jobs run.
