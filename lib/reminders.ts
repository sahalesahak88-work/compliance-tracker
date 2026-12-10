// Renewal reminder logic, shared by the daily cron route
// (app/api/cron/reminders/route.ts) and the CLI script
// (scripts/send-reminders.ts).
//
// Rules:
// - Each license gets at most one email per tier: 90, 60, 30, 7 days
//   before expiry, plus one "expired" notice once the date has passed.
// - Only the tier that matches today is sent. A license added with 50
//   days left gets the 60-day email (saying "50 days"), not the 90 and
//   60 emails on the same day. Skipped larger tiers are marked as done.
// - After the expired notice, a "still expired" follow-up goes out every
//   30 days until the license is renewed. For authorities with a known
//   late rule (MOHAP, see lib/penalties.ts) the emails show the
//   estimated fine and the cancellation date, and stop once the license
//   is cancelled. Others get up to 12 monthly follow-ups.
// - Emails go to everyone at the clinic: the signup email plus every
//   team member.
// - A tier is claimed in the DB before sending, so two overlapping
//   runs can't both send it, and released again if the send fails so
//   the next run retries it.
// - Staff credentials with a CPD target that isn't met yet get a CPD
//   progress line in their 90/60/30/7-day emails (see lib/cpd.ts), and
//   the subject says "CPD behind" when logged points are short of an
//   even pace through the license cycle.

import db from "./db";
import { getCpdEntries, getUsersForClinic, type License } from "./models";
import { describeCpdStatus, getCpdStatus, type CpdStatus } from "./cpd";
import { escapeHtml, formatEmailDate, uniqueEmails } from "./email";
import { formatAed, getLateStatus, type LateStatus } from "./penalties";

export const REMINDER_TIERS = [90, 60, 30, 7] as const;
export type ReminderTier = (typeof REMINDER_TIERS)[number] | "expired";

const TIER_COLUMN: Record<ReminderTier, string> = {
  90: "reminded90",
  60: "reminded60",
  30: "reminded30",
  7: "reminded7",
  expired: "remindedExpired",
};

// Tiers ordered from earliest to latest in a license's life.
const TIER_ORDER: ReminderTier[] = [90, 60, 30, 7, "expired"];

// Reminder days are counted in the clinics' local calendar (UAE by
// default), so "expires today" flips at local midnight, not UTC.
const DEFAULT_TIME_ZONE = "Asia/Dubai";

export function todayInTimeZone(timeZone = process.env.REMINDER_TIME_ZONE || DEFAULT_TIME_ZONE, now = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function toUtcDay(isoDate: string): number {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

// Whole calendar days from `today` until `expiryDate` (negative once expired).
export function daysUntil(expiryDate: string, today: string): number {
  return toUtcDay(expiryDate) - toUtcDay(today);
}

// Which reminder applies on a given day, or null if none yet.
export function tierForDaysLeft(daysLeft: number): ReminderTier | null {
  if (Number.isNaN(daysLeft)) return null;
  if (daysLeft < 0) return "expired";
  for (const tier of [7, 30, 60, 90] as const) {
    if (daysLeft <= tier) return tier;
  }
  return null;
}

export function describeDaysLeft(daysLeft: number): string {
  if (daysLeft === 0) return "expires today";
  if (daysLeft === 1) return "expires tomorrow";
  if (daysLeft > 1) return `expires in ${daysLeft} days`;
  if (daysLeft === -1) return "expired yesterday";
  return `expired ${-daysLeft} days ago`;
}

export interface ReminderEmail {
  to: string[];
  subject: string;
  html: string;
  idempotencyKey: string;
}

export function buildReminderEmail(
  license: Pick<License, "id" | "name" | "number" | "expiryDate">,
  clinicName: string,
  tier: ReminderTier,
  daysLeft: number,
  to: string[],
  appUrl = process.env.APP_URL,
  late: LateStatus | null = null,
  cpd: CpdStatus | null = null
): ReminderEmail {
  const phrase = describeDaysLeft(daysLeft);
  const expired = tier === "expired";
  const urgent = expired || daysLeft <= 30;

  const subjectPrefix = expired ? "Expired: " : urgent ? "Urgent: " : "";
  const cpdShown = !expired && cpd && cpd.state !== "complete" ? cpd : null;
  const subject = `${subjectPrefix}${license.name} ${phrase}${cpdShown?.state === "behind" ? " (CPD behind)" : ""}`;

  const name = escapeHtml(license.name);
  const number = license.number ? ` (#${escapeHtml(license.number)})` : "";
  const date = escapeHtml(formatEmailDate(license.expiryDate));
  const link = appUrl
    ? `<p><a href="${escapeHtml(`${appUrl.replace(/\/$/, "")}/licenses/${encodeURIComponent(license.id)}`)}">Open it in Compliance Tracker</a></p>`
    : "";

  const body = expired
    ? `<p>Your <strong>${name}</strong>${number} expired on <strong>${date}</strong> (${escapeHtml(phrase)}).</p>
       ${lateParagraph(late)}
       <p>Renew it as soon as possible, then record the new expiry date so your records stay compliant.</p>`
    : `<p>Your <strong>${name}</strong>${number} ${escapeHtml(phrase)}, on <strong>${date}</strong>.</p>
       ${cpdShown ? `<p><strong>CPD:</strong> ${escapeHtml(describeCpdStatus(cpdShown))}${cpdShown.target !== null ? " The license can't be renewed until the target is met." : ""}</p>` : ""}
       <p>Please start the renewal process to avoid a compliance gap.</p>`;

  const html = `
    <p>Hi ${escapeHtml(clinicName)} team,</p>
    ${body}
    ${link}
    <p>— Your Compliance Tracker</p>
  `;

  return {
    to,
    subject,
    html,
    // Same license + expiry + tier never sends twice, even if a run
    // crashes between sending and recording it (Resend keeps keys 24h).
    idempotencyKey: `reminder-${license.id}-${license.expiryDate.slice(0, 10)}-${tier}`,
  };
}

function lateParagraph(late: LateStatus | null): string {
  if (!late?.rule) return "";
  const r = late.rule;
  const fine =
    late.estimatedFine !== null
      ? `The estimated late fine so far is <strong>${escapeHtml(formatAed(late.estimatedFine))}</strong> (${r.finePercentPer30Days}% of the fee for each 30 days late).`
      : `${escapeHtml(r.authority)} charges a late fine of ${r.finePercentPer30Days}% of the fee for each 30 days late. Add the fee to the renewal in Compliance Tracker to see an estimate.`;
  const cancel = late.cancellationDate
    ? late.cancelled
      ? ` Under ${escapeHtml(r.authority)} rules the license was cancelled automatically on <strong>${escapeHtml(formatEmailDate(late.cancellationDate))}</strong>.`
      : ` If it is not renewed, ${escapeHtml(r.authority)} cancels it automatically on <strong>${escapeHtml(formatEmailDate(late.cancellationDate))}</strong>.`
    : "";
  return `<p>${fine}${cancel}</p>`;
}

// Monthly "still expired" follow-up, number `followUp` (1, 2, ...).
export function buildOverdueEmail(
  license: Pick<License, "id" | "name" | "number" | "expiryDate">,
  clinicName: string,
  late: LateStatus,
  followUp: number,
  to: string[],
  appUrl = process.env.APP_URL
): ReminderEmail {
  const name = escapeHtml(license.name);
  const number = license.number ? ` (#${escapeHtml(license.number)})` : "";
  const date = escapeHtml(formatEmailDate(license.expiryDate));
  const link = appUrl
    ? `<p><a href="${escapeHtml(`${appUrl.replace(/\/$/, "")}/licenses/${encodeURIComponent(license.id)}`)}">Open it in Compliance Tracker</a></p>`
    : "";

  let subject = late.cancelled
    ? `Cancelled: ${license.name} was not renewed within ${late.rule?.cancelAfterMonths} months`
    : `Still expired: ${license.name} (${late.daysLate} days)`;
  if (!late.cancelled && late.estimatedFine !== null) {
    subject += `, est. fine ${formatAed(late.estimatedFine)}`;
  }

  const action = late.cancelled
    ? `<p>You will likely need to apply for a new license. Contact ${escapeHtml(late.rule?.authority ?? "the authority")} to confirm the next steps.</p>`
    : `<p>Renew it as soon as possible, then record the new expiry date so these reminders stop.</p>`;

  const html = `
    <p>Hi ${escapeHtml(clinicName)} team,</p>
    <p>Your <strong>${name}</strong>${number} expired on <strong>${date}</strong> and is still not renewed (${late.daysLate} days late).</p>
    ${lateParagraph(late)}
    ${action}
    ${link}
    <p>— Your Compliance Tracker</p>
  `;

  return {
    to,
    subject,
    html,
    idempotencyKey: `reminder-${license.id}-${license.expiryDate.slice(0, 10)}-overdue-${followUp}`,
  };
}

// Sends one email; resolves on success and throws on failure.
export type SendEmail = (email: ReminderEmail) => Promise<void>;

export interface ReminderRunResult {
  today: string;
  sent: { licenseId: string; tier: ReminderTier | `overdue-${number}`; recipients: number }[];
  failed: { licenseId: string; tier: ReminderTier | `overdue-${number}`; error: string }[];
  skippedNoRecipients: number;
}

type LicenseRow = License & {
  remindedExpired: number;
  feeAmount: string | null;
  clinicEmail: string;
  clinicName: string;
};

function flagValue(row: LicenseRow, tier: ReminderTier): number {
  return Number((row as unknown as Record<string, unknown>)[TIER_COLUMN[tier]] ?? 0);
}

// Atomically mark `tier` and every earlier tier as sent, but only if
// `tier` wasn't already. Returns false if another run got there first.
function claimTier(id: string, tier: ReminderTier): boolean {
  const upTo = TIER_ORDER.slice(0, TIER_ORDER.indexOf(tier) + 1);
  const set = upTo.map((t) => `${TIER_COLUMN[t]} = 1`).join(", ");
  const result = db
    .prepare(`UPDATE licenses SET ${set} WHERE id = ? AND ${TIER_COLUMN[tier]} = 0`)
    .run(id);
  return Number(result.changes) > 0;
}

// Put the flags back how they were, so a failed send is retried.
function releaseTier(row: LicenseRow, tier: ReminderTier): void {
  const upTo = TIER_ORDER.slice(0, TIER_ORDER.indexOf(tier) + 1);
  const set = upTo.map((t) => `${TIER_COLUMN[t]} = ?`).join(", ");
  db.prepare(`UPDATE licenses SET ${set} WHERE id = ?`).run(
    ...upTo.map((t) => flagValue(row, t)),
    row.id
  );
}

// Same claim/release pattern for the numbered monthly follow-ups.
function claimFollowUp(id: string, followUp: number): boolean {
  const result = db
    .prepare(`UPDATE licenses SET overdueRemindersSent = ? WHERE id = ? AND overdueRemindersSent < ?`)
    .run(followUp, id, followUp);
  return Number(result.changes) > 0;
}

function releaseFollowUp(row: LicenseRow, followUp: number): void {
  db.prepare(`UPDATE licenses SET overdueRemindersSent = ? WHERE id = ? AND overdueRemindersSent = ?`).run(
    Number(row.overdueRemindersSent ?? 0),
    row.id,
    followUp
  );
}

export async function runReminders(
  send: SendEmail,
  today: string = todayInTimeZone()
): Promise<ReminderRunResult> {
  const result: ReminderRunResult = { today, sent: [], failed: [], skippedNoRecipients: 0 };

  // Anything within 90 days, or expired in roughly the last year (for
  // the monthly follow-ups). Which email is due happens in JS below.
  const rows = db
    .prepare(
      `SELECT licenses.*, clinics.email AS clinicEmail, clinics.name AS clinicName,
         (SELECT feeAmount FROM renewals
          WHERE renewals.licenseId = licenses.id
            AND feeAmount IS NOT NULL AND trim(feeAmount) != ''
          ORDER BY renewals.createdAt DESC LIMIT 1) AS feeAmount
       FROM licenses
       JOIN clinics ON clinics.id = licenses.clinicId
       WHERE date(licenses.expiryDate) <= date(?, '+90 days')
         AND (remindedExpired = 0 OR date(licenses.expiryDate) >= date(?, '-400 days'))
       ORDER BY licenses.expiryDate ASC`
    )
    .all(today, today) as unknown as LicenseRow[];

  const recipientsByClinic = new Map<string, string[]>();

  for (const row of rows) {
    const daysLeft = daysUntil(row.expiryDate, today);
    const tier = tierForDaysLeft(daysLeft);
    if (!tier) continue;
    const late = getLateStatus(row, today, row.feeAmount);

    // Expired notice already sent: maybe a monthly follow-up is due.
    let followUp = 0;
    if (flagValue(row, tier)) {
      if (tier !== "expired" || !late) continue;
      const sentSoFar = Number(row.overdueRemindersSent ?? 0);
      if (late.followUpsDue <= sentSoFar) continue;
      followUp = late.followUpsDue;
    }

    let to = recipientsByClinic.get(row.clinicId);
    if (!to) {
      to = uniqueEmails([row.clinicEmail, ...getUsersForClinic(row.clinicId).map((u) => u.email)]);
      recipientsByClinic.set(row.clinicId, to);
    }
    if (to.length === 0) {
      result.skippedNoRecipients++;
      continue;
    }

    if (followUp > 0) {
      const label = `overdue-${followUp}` as const;
      if (!claimFollowUp(row.id, followUp)) continue;
      try {
        await send(buildOverdueEmail(row, row.clinicName, late!, followUp, to));
        result.sent.push({ licenseId: row.id, tier: label, recipients: to.length });
      } catch (err) {
        releaseFollowUp(row, followUp);
        result.failed.push({
          licenseId: row.id,
          tier: label,
          error: err instanceof Error ? err.message : String(err),
        });
      }
      continue;
    }

    if (!claimTier(row.id, tier)) continue;
    // A license that was already long expired when first seen gets just
    // the expired notice today, not every missed follow-up as well.
    if (tier === "expired" && late) {
      db.prepare(`UPDATE licenses SET overdueRemindersSent = ? WHERE id = ?`).run(late.followUpsDue, row.id);
    }

    try {
      const cpd =
        row.typeKey === "staff_credential" && tier !== "expired"
          ? getCpdStatus(row, getCpdEntries(row.id), today)
          : null;
      await send(buildReminderEmail(row, row.clinicName, tier, daysLeft, to, undefined, late, cpd));
      result.sent.push({ licenseId: row.id, tier, recipients: to.length });
    } catch (err) {
      releaseTier(row, tier);
      if (tier === "expired") {
        db.prepare(`UPDATE licenses SET overdueRemindersSent = ? WHERE id = ?`).run(
          Number(row.overdueRemindersSent ?? 0),
          row.id
        );
      }
      result.failed.push({
        licenseId: row.id,
        tier,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return result;
}

// Default sender using Resend. Constructed lazily because Resend's
// constructor throws without an API key, which would break `next build`.
export async function createResendSender(): Promise<SendEmail> {
  if (!process.env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY is not set");
  }
  const { Resend } = await import("resend");
  const resend = new Resend(process.env.RESEND_API_KEY);
  const from = process.env.REMINDER_FROM_EMAIL || "reminders@yourdomain.com";

  return async (email) => {
    // Resend reports API errors in the return value, not by throwing,
    // so check it explicitly. Otherwise a rejected send looks sent.
    const { error } = await resend.emails.send(
      { from, to: email.to, subject: email.subject, html: email.html },
      { idempotencyKey: email.idempotencyKey }
    );
    if (error) throw new Error(`${error.name}: ${error.message}`);
  };
}
