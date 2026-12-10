// Small helpers shared by every email the app sends (reminders,
// digests, password resets). Kept free of node:sqlite and Resend
// imports so it's safe to import from anywhere, including tests.

// Escape user-entered text before putting it into an email's HTML.
// License names, numbers, and clinic names are typed by users, so
// without this a name like `<a href=...>` would render as markup.
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// "2026-12-10" -> "10 Dec 2026". Fixed locale and UTC so the output
// doesn't depend on the server's locale or time zone (expiry dates
// are stored as plain calendar dates, not instants).
export function formatEmailDate(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

// Everyone at a clinic who should hear about its licenses: the
// clinic's signup email plus every team member, de-duplicated
// case-insensitively (the signup email is normally also the owner's
// user row, see the multi-user migration in lib/db.ts).
export function uniqueEmails(emails: (string | null | undefined)[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of emails) {
    const email = (raw ?? "").trim();
    if (!email) continue;
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(email);
  }
  return result;
}
