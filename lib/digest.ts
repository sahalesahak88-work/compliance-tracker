// Weekly digest: one email per clinic, to every team member who
// hasn't opted out, listing what has lapsed, what lapses in the next
// 90 days, and where each open renewal stands. Sent by the Monday
// cron (app/api/cron/weekly-digest) or `npx tsx scripts/send-weekly-digest.ts`.
//
// Requires RESEND_API_KEY. Optional: REMINDER_FROM_EMAIL (sender) and
// APP_URL (so the email can link to each item).

import { Resend } from "resend";
import {
  getClinicsForDigest,
  getDigestRecipients,
  getLicensesForClinic,
  getOpenRenewalsForClinic,
  type Clinic,
  type License,
  type Renewal,
} from "./models";
import { getTypeDef } from "./categoryTypes";
import { RENEWAL_STAGE_LABELS } from "./renewalStages";

export const DIGEST_WINDOW_DAYS = 90;

export interface DigestItem {
  id: string;
  name: string;
  typeLabel: string;
  expiryDate: string;
  daysLeft: number;
  renewalStage: string | null;
}

export interface ClinicDigest {
  clinic: Pick<Clinic, "id" | "name">;
  expired: DigestItem[];
  within30: DigestItem[];
  within90: DigestItem[];
  inProgressCount: number;
}

// Whole days from `today` to a YYYY-MM-DD date, both taken as UTC
// calendar dates so the result doesn't drift with server time zone.
export function daysUntil(dateStr: string, today: Date): number {
  const target = Date.UTC(+dateStr.slice(0, 4), +dateStr.slice(5, 7) - 1, +dateStr.slice(8, 10));
  const base = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((target - base) / 86_400_000);
}

export function buildClinicDigest(
  clinic: Pick<Clinic, "id" | "name">,
  licenses: License[],
  openRenewals: Record<string, Renewal>,
  today: Date = new Date()
): ClinicDigest {
  const digest: ClinicDigest = { clinic, expired: [], within30: [], within90: [], inProgressCount: 0 };
  for (const l of licenses) {
    const daysLeft = daysUntil(l.expiryDate, today);
    if (daysLeft > DIGEST_WINDOW_DAYS) continue;
    const renewal = openRenewals[l.id];
    const item: DigestItem = {
      id: l.id,
      name: l.name,
      typeLabel: getTypeDef(l.typeKey || "license_permit").label,
      expiryDate: l.expiryDate.slice(0, 10),
      daysLeft,
      renewalStage: renewal ? renewal.stage : null,
    };
    if (renewal) digest.inProgressCount++;
    if (daysLeft < 0) digest.expired.push(item);
    else if (daysLeft <= 30) digest.within30.push(item);
    else digest.within90.push(item);
  }
  const byDate = (a: DigestItem, b: DigestItem) => a.daysLeft - b.daysLeft;
  digest.expired.sort(byDate);
  digest.within30.sort(byDate);
  digest.within90.sort(byDate);
  return digest;
}

export function digestIsEmpty(d: ClinicDigest): boolean {
  return d.expired.length + d.within30.length + d.within90.length === 0;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function formatDate(dateStr: string): string {
  return `${+dateStr.slice(8, 10)} ${MONTHS[+dateStr.slice(5, 7) - 1]} ${dateStr.slice(0, 4)}`;
}

function whenText(daysLeft: number): string {
  if (daysLeft < 0) return `${-daysLeft} day${daysLeft === -1 ? "" : "s"} ago`;
  if (daysLeft === 0) return "today";
  return `in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`;
}

export function digestSubject(d: ClinicDigest): string {
  const parts: string[] = [];
  if (d.expired.length) parts.push(`${d.expired.length} expired`);
  if (d.within30.length) parts.push(`${d.within30.length} due within 30 days`);
  if (d.within90.length) parts.push(`${d.within90.length} due within 90 days`);
  return `Weekly compliance digest: ${parts.join(", ") || "nothing due"}`;
}

function section(title: string, color: string, items: DigestItem[], appUrl: string | null): string {
  if (items.length === 0) return "";
  const rows = items
    .map((i) => {
      const name = appUrl
        ? `<a href="${escapeHtml(`${appUrl}/licenses/${i.id}`)}" style="color:#0f2b33;font-weight:600;text-decoration:none">${escapeHtml(i.name)}</a>`
        : `<strong>${escapeHtml(i.name)}</strong>`;
      const stage = i.renewalStage
        ? `<span style="color:#1f7a6f">Renewal: ${escapeHtml(RENEWAL_STAGE_LABELS[i.renewalStage] ?? i.renewalStage)}</span>`
        : `<span style="color:#5f757b">No renewal started</span>`;
      return `<tr>
        <td style="padding:8px 0;border-top:1px solid #dde5e0">${name}<br><span style="color:#5f757b;font-size:13px">${escapeHtml(i.typeLabel)}</span></td>
        <td style="padding:8px 0 8px 12px;border-top:1px solid #dde5e0;white-space:nowrap;font-size:13px">${formatDate(i.expiryDate)}<br><span style="color:${color}">${whenText(i.daysLeft)}</span></td>
        <td style="padding:8px 0 8px 12px;border-top:1px solid #dde5e0;font-size:13px">${stage}</td>
      </tr>`;
    })
    .join("");
  return `<h3 style="font-size:15px;margin:24px 0 4px;color:${color}">${escapeHtml(title)} (${items.length})</h3>
    <table style="width:100%;border-collapse:collapse;font-size:14px;table-layout:fixed">
      <colgroup><col style="width:50%"><col style="width:22%"><col style="width:28%"></colgroup>${rows}</table>`;
}

export function renderDigestHtml(d: ClinicDigest, appUrl: string | null = process.env.APP_URL || null): string {
  const base = appUrl ? appUrl.replace(/\/$/, "") : null;
  const total = d.expired.length + d.within30.length + d.within90.length;
  return `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#0f2b33;max-width:640px">
    <p>Hi ${escapeHtml(d.clinic.name)} team,</p>
    <p>${total} item${total === 1 ? "" : "s"} need${total === 1 ? "s" : ""} attention in the next ${DIGEST_WINDOW_DAYS} days.
      ${d.inProgressCount} renewal${d.inProgressCount === 1 ? " is" : "s are"} in progress.</p>
    ${section("Expired", "#c22f35", d.expired, base)}
    ${section("Due within 30 days", "#c22f35", d.within30, base)}
    ${section("Due in 31–90 days", "#8f5a00", d.within90, base)}
    ${base ? `<p style="margin-top:24px"><a href="${escapeHtml(`${base}/dashboard`)}" style="color:#0f2b33">Open the dashboard</a></p>` : ""}
    <p style="color:#5f757b;font-size:12px;margin-top:24px">You get this every Monday. Turn it off under Settings → Notifications.</p>
  </div>`;
}

export function buildDigestForClinic(clinic: Pick<Clinic, "id" | "name">, today: Date = new Date()): ClinicDigest {
  return buildClinicDigest(clinic, getLicensesForClinic(clinic.id), getOpenRenewalsForClinic(clinic.id), today);
}

export interface DigestRunResult {
  clinics: number;
  sent: number;
  skippedEmpty: number;
  failed: number;
}

export async function sendWeeklyDigests(today: Date = new Date()): Promise<DigestRunResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("RESEND_API_KEY is not set.");
  const resend = new Resend(apiKey);
  const from = process.env.REMINDER_FROM_EMAIL || "reminders@yourdomain.com";

  const result: DigestRunResult = { clinics: 0, sent: 0, skippedEmpty: 0, failed: 0 };
  for (const clinic of getClinicsForDigest()) {
    result.clinics++;
    const digest = buildDigestForClinic(clinic, today);
    if (digestIsEmpty(digest)) {
      result.skippedEmpty++;
      continue;
    }
    const subject = digestSubject(digest);
    const html = renderDigestHtml(digest);
    for (const recipient of getDigestRecipients(clinic.id)) {
      try {
        const { error } = await resend.emails.send({ from, to: recipient.email, subject, html });
        if (error) throw new Error(error.message);
        result.sent++;
      } catch (err) {
        result.failed++;
        console.error(`Weekly digest to user ${recipient.id} failed:`, err);
      }
    }
  }
  return result;
}
