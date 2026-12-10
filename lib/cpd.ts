// Continuing Professional Development (CPD / CME) tracking for staff
// credentials. Plain data and pure functions (no node:sqlite import),
// so client components and tests can use it too.
//
// Source for the DHA numbers: DHA "Manual for Licensing Healthcare
// Professionals" (May 2025), sections 15.3 and 18:
//   - Annual CPD points: physicians and dentists 40, nurses 20,
//     pharmacists 20, allied health and TCAM 10.
//   - A license renewed for 2 or 3 years needs 2x or 3x the annual
//     points, all earned before the license expires.
//   - At least 70% of the points must be in the professional's
//     specialty; online activities count if specialty related.
//   - Extra points don't carry forward to the next cycle.
// https://dha.gov.ae/uploads/052025/Manual%20For%20Licensing%20Healthcare%20Professionals-Final202555984.pdf
//
// DOH, MOHAP and DHCR don't publish a per-profession table we could
// confirm from an official source, so for those the clinic enters the
// required points per year on the credential itself.

export const PROFESSIONS = [
  "Physician",
  "Dentist",
  "Nurse / Midwife",
  "Pharmacist",
  "Allied health",
  "TCAM",
  "Other",
] as const;
export type Profession = (typeof PROFESSIONS)[number];

// Annual CPD points by profession, per authority. Only authorities
// whose rules we could verify are listed.
export const CPD_ANNUAL_REQUIREMENTS: Record<string, Partial<Record<Profession, number>>> = {
  DHA: {
    Physician: 40,
    Dentist: 40,
    "Nurse / Midwife": 20,
    Pharmacist: 20,
    "Allied health": 10,
    TCAM: 10,
  },
};

// DHA: at least this share of the points must be in the specialty.
export const DHA_SPECIALTY_SHARE = 0.7;

export const CPD_GUIDANCE =
  "DHA: 40 points a year for physicians and dentists, 20 for nurses and pharmacists, 10 for allied health and TCAM, multiplied by the license years, at least 70% in the specialty. DOH / MOHAP / DHCR: confirm the target with the authority and enter it on the credential.";

export interface CpdEntryLike {
  activityDate: string;
  points: number;
  inSpecialty: number | boolean;
}

export interface CpdCredential {
  authority?: string | null;
  profession?: string | null;
  cpdRequiredPoints?: string | null;
  issuedDate?: string | null;
  // Set when the credential is renewed: the new CPD cycle starts here
  // (the old expiry date), so last cycle's points don't count again.
  cpdCycleStart?: string | null;
  expiryDate: string;
}

export type CpdState = "complete" | "on_track" | "behind" | "no_target";

export interface CpdStatus {
  state: CpdState;
  // Points per year and for the whole license cycle (null if unknown).
  annualTarget: number | null;
  target: number | null;
  // Where the target came from: an authority rule or the clinic's own number.
  targetSource: "authority" | "custom" | null;
  cycleYears: number;
  cycleStart: string;
  cycleEnd: string;
  earned: number;
  specialtyEarned: number;
  // Points you'd expect by today if earned evenly across the cycle.
  expectedByNow: number | null;
  remaining: number | null;
  // DHA only: specialty points still needed to reach 70% of the target.
  specialtyShortfall: number | null;
}

function toUtcDay(isoDate: string): number {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

function minusYears(isoDate: string, years: number): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  const target = new Date(Date.UTC(y - years, m - 1, 1));
  const lastDay = new Date(Date.UTC(y - years, m, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

export function parsePoints(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

// License length in whole years (1 to 3), from issued to expiry date.
// Without an issued date, assume a one-year license.
export function cycleYearsFor(issuedDate: string | null | undefined, expiryDate: string): number {
  if (!issuedDate) return 1;
  const days = toUtcDay(expiryDate) - toUtcDay(issuedDate);
  if (!Number.isFinite(days) || days <= 0) return 1;
  return Math.min(3, Math.max(1, Math.round(days / 365.25)));
}

export function annualTargetFor(cred: CpdCredential): { points: number | null; source: CpdStatus["targetSource"] } {
  const custom = parsePoints(cred.cpdRequiredPoints);
  if (custom !== null) return { points: custom, source: "custom" };
  const byAuthority = cred.authority ? CPD_ANNUAL_REQUIREMENTS[cred.authority] : undefined;
  const fromRule = cred.profession ? byAuthority?.[cred.profession as Profession] : undefined;
  return fromRule ? { points: fromRule, source: "authority" } : { points: null, source: null };
}

// Entries count when dated inside the current cycle (cycle start up to
// the expiry date, inclusive) and not after today.
export function getCpdStatus(cred: CpdCredential, entries: CpdEntryLike[], today: string): CpdStatus {
  // The later of the issued date and the last renewal's cycle start.
  const starts = [cred.cpdCycleStart, cred.issuedDate].filter((d): d is string => Boolean(d)).map((d) => d.slice(0, 10));
  const startDate = starts.sort().at(-1) ?? null;
  const cycleYears = cycleYearsFor(startDate, cred.expiryDate);
  const cycleEnd = cred.expiryDate.slice(0, 10);
  const cycleStart = startDate ? startDate.slice(0, 10) : minusYears(cycleEnd, 1);

  // Future-dated activities are kept but don't count until they happen.
  const lastCounted = Math.min(toUtcDay(cycleEnd), toUtcDay(today));
  const inCycle = entries.filter((e) => {
    const d = toUtcDay(e.activityDate);
    return d >= toUtcDay(cycleStart) && d <= lastCounted;
  });
  const earned = round1(inCycle.reduce((sum, e) => sum + (Number(e.points) || 0), 0));
  const specialtyEarned = round1(
    inCycle.filter((e) => Boolean(Number(e.inSpecialty))).reduce((sum, e) => sum + (Number(e.points) || 0), 0)
  );

  const { points: annualTarget, source } = annualTargetFor(cred);
  const base = { cycleYears, cycleStart, cycleEnd, earned, specialtyEarned, annualTarget, targetSource: source };

  if (annualTarget === null) {
    return { ...base, state: "no_target", target: null, expectedByNow: null, remaining: null, specialtyShortfall: null };
  }

  const target = round1(annualTarget * cycleYears);
  const total = toUtcDay(cycleEnd) - toUtcDay(cycleStart);
  const elapsed = toUtcDay(today) - toUtcDay(cycleStart);
  const fraction = total > 0 ? Math.min(1, Math.max(0, elapsed / total)) : 1;
  const expectedByNow = round1(target * fraction);
  const remaining = round1(Math.max(0, target - earned));

  const specialtyShortfall =
    cred.authority === "DHA"
      ? round1(Math.max(0, target * DHA_SPECIALTY_SHARE - specialtyEarned))
      : null;

  let state: CpdState;
  if (remaining === 0 && !specialtyShortfall) state = "complete";
  else if (earned < expectedByNow) state = "behind";
  else state = "on_track";

  return { ...base, state, target, expectedByNow, remaining, specialtyShortfall };
}

// One-line summary for emails and the detail page.
export function describeCpdStatus(status: CpdStatus): string {
  if (status.state === "no_target") {
    return `${status.earned} CPD points logged this cycle. No target set: add the required points per year on this credential.`;
  }
  let text = `${status.earned} of ${status.target} CPD points logged`;
  if (status.state === "complete") return `${text}. Target met.`;
  text += `, ${status.remaining} still needed`;
  if (status.state === "behind") text += ` (should be at about ${status.expectedByNow} by now)`;
  if (status.specialtyShortfall) text += `. At least ${status.specialtyShortfall} more must be in the specialty`;
  return `${text}.`;
}

export const CPD_STATE_LABELS: Record<CpdState, string> = {
  complete: "Target met",
  on_track: "On track",
  behind: "Behind",
  no_target: "No target set",
};
