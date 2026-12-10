# Privacy and hosting (UAE)

## Document scanning

"Upload to auto-fill" sends the uploaded file to an external AI service.
Licence scans can carry personal data (Emirates ID, passport, staff
details), so scanning is off by default and needs both:

1. **Server config** (environment variables)
   - `SCAN_PROVIDER=gemini` (anything else, or unset, turns scanning off)
   - `GEMINI_API_KEY` from a Google Cloud project with **billing enabled**
   - `GEMINI_PAID_TIER=true` to confirm the key is paid. Google's free tier
     may use prompts and files to improve its products; the paid tier does
     not ([Gemini API terms](https://ai.google.dev/gemini-api/terms)).
2. **Clinic opt-in**: an owner or admin ticks "Allow document scanning" in
   Settings.

Each upload first shows a notice that the file leaves the UAE and must not
contain Emirates ID, passport or patient details. The route does not store
the file; it is kept only if the user attaches it to the item.

## Privacy notice

`/privacy` is a plain-language notice for the UAE Personal Data Protection
Law (Federal Decree-Law No. 45 of 2021). Set:

- `PRIVACY_CONTACT_EMAIL`: who handles data requests
- `HOSTING_REGION`: shown on the page, for example "Microsoft Azure UAE North (Dubai)"

## Patient data

Not in scope. The app tracks licences and permits only. Health data is
covered by Federal Law No. 2 of 2019 (ICT in health fields), which requires
it to be stored inside the UAE. Keep patient data out of notes and
attachments.

## Hosting region (to decide)

The app is not hosted yet. Options with UAE data centres:

- Microsoft Azure: UAE North (Dubai), UAE Central (Abu Dhabi)
- AWS: Middle East (UAE) `me-central-1`
- Oracle Cloud: Dubai, Abu Dhabi
- Local providers (e.g. G42 / Core42, du, e&)

The app uses a SQLite file and local upload storage, so it needs a host with
a persistent disk (a VM or container with a volume), not a serverless
platform.
