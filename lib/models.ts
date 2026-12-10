import db, { type UserRole } from "./db";
import { randomUUID } from "crypto";

export interface Clinic {
  id: string;
  name: string;
  authority: string;
  email: string;
  password: string; // hashed
  createdAt: string;
  // 1 when an owner/admin has turned document scanning on.
  documentScanning?: number;
}

// A clinic can have several users (owner/admin/member) sharing the
// same clinic data — see the "multi-user" migration note in
// lib/db.ts. This is the authoritative account/login record; the
// Clinic type above stays for clinic-level identity (name, authority)
// and is what license rows are scoped to (clinicId), same as before.
export interface User {
  id: string;
  clinicId: string;
  name: string;
  email: string;
  password: string; // hashed
  role: UserRole;
  createdAt: string;
  // Bumped on password change/reset; tokens carrying an older value
  // are rejected (see lib/session.ts resolveSessionToken).
  sessionVersion: number;
}

export interface License {
  id: string;
  clinicId: string;
  name: string;
  category: string;
  authority: string;
  number: string | null;
  issuedDate: string | null;
  expiryDate: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  reminded90: number;
  reminded60: number;
  reminded30: number;
  reminded7: number;
  remindedExpired: number;
  overdueRemindersSent: number;
  // Phase 1.7 — category type + user-created category this item
  // belongs to, plus the nullable type-specific fields. `expiryDate`
  // above stays the single universal "due date" for every type (what
  // reminders/sorting/calendar key off), so e.g. a Facility item's
  // "next inspection due" is stored in expiryDate too, not a
  // separate column — keeps the existing reminder/calendar/export
  // code working unchanged for every type.
  typeKey: string;
  categoryId: string | null;
  staffName: string | null;
  credentialType: string | null;
  profession: string | null;
  cpdRequiredPoints: string | null;
  cpdCycleStart: string | null;
  equipmentName: string | null;
  serialNumber: string | null;
  lastCalibratedDate: string | null;
  lastServicedDate: string | null;
  technician: string | null;
  vendor: string | null;
  policyNumber: string | null;
  provider: string | null;
  coverageType: string | null;
  vendorName: string | null;
  contractType: string | null;
  startDate: string | null;
  itemName: string | null;
  location: string | null;
  lastInspectedDate: string | null;
}

// Every optional/type-specific column on `licenses` beyond the core
// id/clinicId/name/expiryDate/createdAt/updatedAt/reminded* fields.
// createLicense and updateLicense build their SQL from this list so
// adding a new type-specific field later only means adding it here
// (and as a column in lib/db.ts) — no other code needs to change.
export const LICENSE_OPTIONAL_FIELDS = [
  "category",
  "authority",
  "number",
  "issuedDate",
  "notes",
  "typeKey",
  "categoryId",
  "staffName",
  "credentialType",
  "profession",
  "cpdRequiredPoints",
  "equipmentName",
  "serialNumber",
  "lastCalibratedDate",
  "lastServicedDate",
  "technician",
  "vendor",
  "policyNumber",
  "provider",
  "coverageType",
  "vendorName",
  "contractType",
  "startDate",
  "itemName",
  "location",
  "lastInspectedDate",
] as const;
export type LicenseOptionalField = (typeof LICENSE_OPTIONAL_FIELDS)[number];

// ---------- Clinic queries ----------

export function createClinic(data: {
  name: string;
  authority: string;
  email: string;
  hashedPassword: string;
}): Clinic {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO clinics (id, name, authority, email, password)
     VALUES (?, ?, ?, ?, ?)`
  ).run(id, data.name, data.authority, data.email, data.hashedPassword);
  return getClinicById(id)!;
}

export function getClinicByEmail(email: string): Clinic | undefined {
  const row = db
    .prepare(`SELECT * FROM clinics WHERE lower(email) = lower(?)`)
    .get(email);
  return row ? (JSON.parse(JSON.stringify(row)) as Clinic) : undefined;
}

export function getClinicById(id: string): Clinic | undefined {
  const row = db
    .prepare(`SELECT * FROM clinics WHERE id = ?`)
    .get(id);
  return row ? (JSON.parse(JSON.stringify(row)) as Clinic) : undefined;
}

// Clinic name + issuing authority are the only profile fields users
// can change — email is the login identifier and password has its
// own dedicated function below, both kept separate from this so a
// name/authority edit can never accidentally touch credentials.
export function updateClinicProfile(
  id: string,
  data: { name: string; authority: string }
): void {
  db.prepare(`UPDATE clinics SET name = ?, authority = ? WHERE id = ?`).run(
    data.name,
    data.authority,
    id
  );
}

export function setClinicDocumentScanning(id: string, enabled: boolean): void {
  db.prepare(`UPDATE clinics SET documentScanning = ? WHERE id = ?`).run(enabled ? 1 : 0, id);
}

export function updateClinicPassword(id: string, hashedPassword: string): void {
  db.prepare(`UPDATE clinics SET password = ? WHERE id = ?`).run(hashedPassword, id);
}

// ---------- User queries (multi-user / team) ----------

export function createUser(data: {
  clinicId: string;
  name: string;
  email: string;
  hashedPassword: string;
  role: UserRole;
}): User {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO users (id, clinicId, name, email, password, role)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, data.clinicId, data.name, data.email, data.hashedPassword, data.role);
  return getUserById(id)!;
}

export function getUserByEmail(email: string): User | undefined {
  const row = db.prepare(`SELECT * FROM users WHERE lower(email) = lower(?)`).get(email);
  return row ? (JSON.parse(JSON.stringify(row)) as User) : undefined;
}

export function getUserById(id: string): User | undefined {
  const row = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id);
  return row ? (JSON.parse(JSON.stringify(row)) as User) : undefined;
}

export function getUsersForClinic(clinicId: string): User[] {
  const rows = db
    .prepare(`SELECT * FROM users WHERE clinicId = ? ORDER BY createdAt ASC`)
    .all(clinicId);
  return JSON.parse(JSON.stringify(rows)) as User[];
}

// Owners are the only role that can manage team/billing without
// restriction, so the app must never end up with zero of them for a
// clinic. Role changes and removals both check this before acting.
export function countOwners(clinicId: string): number {
  const row = db
    .prepare(`SELECT COUNT(*) as count FROM users WHERE clinicId = ? AND role = 'owner'`)
    .get(clinicId) as { count: number };
  return row.count;
}

export function updateUserRole(id: string, role: UserRole): void {
  db.prepare(`UPDATE users SET role = ? WHERE id = ?`).run(role, id);
}

export function updateUserProfile(id: string, name: string): void {
  db.prepare(`UPDATE users SET name = ? WHERE id = ?`).run(name, id);
}

// Also bumps sessionVersion, which signs the user out everywhere:
// every session token issued before this call stops being accepted.
export function updateUserPassword(id: string, hashedPassword: string): void {
  db.prepare(
    `UPDATE users SET password = ?, sessionVersion = sessionVersion + 1 WHERE id = ?`
  ).run(hashedPassword, id);
}

export function deleteUser(id: string): void {
  db.prepare(`DELETE FROM users WHERE id = ?`).run(id);
}

// ---------- Password reset queries ----------

export interface PasswordReset {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

// Any outstanding (unused) reset row for this user is marked used
// before issuing a new one, so requesting a fresh link invalidates
// old links from the same request flow instead of leaving several
// valid links outstanding at once.
export function createPasswordReset(data: {
  userId: string;
  tokenHash: string;
  expiresAt: string;
}): PasswordReset {
  db.prepare(
    `UPDATE password_resets SET usedAt = datetime('now') WHERE userId = ? AND usedAt IS NULL`
  ).run(data.userId);

  const id = randomUUID();
  db.prepare(
    `INSERT INTO password_resets (id, userId, tokenHash, expiresAt)
     VALUES (?, ?, ?, ?)`
  ).run(id, data.userId, data.tokenHash, data.expiresAt);
  return getPasswordResetById(id)!;
}

export function getPasswordResetById(id: string): PasswordReset | undefined {
  const row = db.prepare(`SELECT * FROM password_resets WHERE id = ?`).get(id);
  return row ? (JSON.parse(JSON.stringify(row)) as PasswordReset) : undefined;
}

// Only returns a row that is unused and not yet expired — a match on
// tokenHash alone isn't enough, since an already-used or stale link
// should behave exactly like an unrecognized one to the caller.
export function getValidPasswordReset(tokenHash: string): PasswordReset | undefined {
  const row = db
    .prepare(
      `SELECT * FROM password_resets
       WHERE tokenHash = ? AND usedAt IS NULL AND datetime(expiresAt) > datetime('now')`
    )
    .get(tokenHash);
  return row ? (JSON.parse(JSON.stringify(row)) as PasswordReset) : undefined;
}

export function markPasswordResetUsed(id: string): void {
  db.prepare(`UPDATE password_resets SET usedAt = datetime('now') WHERE id = ?`).run(id);
}

// ---------- License history ----------

export interface LicenseHistoryEntry {
  id: string;
  licenseId: string;
  action: "created" | "updated" | "renewed" | "renewal" | "document_added" | "document_removed" | "cpd_added" | "cpd_removed";
  changes: string | null; // JSON string of { field: { from, to } }
  userId: string | null;
  userName: string | null;
  createdAt: string;
}

// `actor` is best-effort attribution — routes pass it when the
// caller's token resolves to a specific user (getAuthenticatedUser),
// and omit it for an old pre-multi-user token. Either way the entry
// still gets recorded; it just shows "Someone on the team" instead
// of a name when actor is missing (see the detail page).
function recordLicenseHistory(
  licenseId: string,
  action: LicenseHistoryEntry["action"],
  changes: Record<string, { from: unknown; to: unknown }> | null,
  actor?: { id: string; name: string } | null
): void {
  db.prepare(
    `INSERT INTO license_history (id, licenseId, action, changes, userId, userName)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    randomUUID(),
    licenseId,
    action,
    changes ? JSON.stringify(changes) : null,
    actor?.id ?? null,
    actor?.name ?? null
  );
}

export function getLicenseHistory(licenseId: string): LicenseHistoryEntry[] {
  const rows = db
    .prepare(`SELECT * FROM license_history WHERE licenseId = ? ORDER BY createdAt DESC`)
    .all(licenseId);
  return JSON.parse(JSON.stringify(rows)) as LicenseHistoryEntry[];
}

// ---------- License queries ----------

export function createLicense(
  data: {
    clinicId: string;
    name: string;
    expiryDate: string;
  } & Partial<Record<LicenseOptionalField, string | null>>,
  actor?: { id: string; name: string } | null
): License {
  const id = randomUUID();
  // authority is NOT NULL; an optional authority left blank (staff
  // credentials) is stored as "Other".
  if (data.authority === null) data = { ...data, authority: "Other" };

  const presentFields = LICENSE_OPTIONAL_FIELDS.filter((f) => data[f] !== undefined);
  const columns = ["id", "clinicId", "name", "expiryDate", ...presentFields];
  const placeholders = columns.map(() => "?").join(", ");
  const values = [
    id,
    data.clinicId,
    data.name,
    data.expiryDate,
    ...presentFields.map((f) => data[f] ?? null),
  ];

  db.prepare(
    `INSERT INTO licenses (${columns.join(", ")}) VALUES (${placeholders})`
  ).run(...(values as (string | null)[]));

  recordLicenseHistory(id, "created", null, actor);

  return getLicenseById(id)!;
}

// Bulk insert used by CSV import. Wrapped in a transaction so a
// failure partway through doesn't leave a half-imported batch.
export function createLicenses(
  clinicId: string,
  rows: ({
    name: string;
    expiryDate: string;
  } & Partial<Record<LicenseOptionalField, string | null>>)[],
  actor?: { id: string; name: string } | null
): License[] {
  const created: License[] = [];
  db.exec("BEGIN");
  try {
    for (const row of rows) {
      created.push(createLicense({ clinicId, ...row }, actor));
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return created;
}

export function getLicenseById(id: string): License | undefined {
  const row = db
    .prepare(`SELECT * FROM licenses WHERE id = ?`)
    .get(id);
  return row ? (JSON.parse(JSON.stringify(row)) as License) : undefined;
}

export function getLicensesForClinic(clinicId: string): License[] {
  const rows = db
    .prepare(`SELECT * FROM licenses WHERE clinicId = ? ORDER BY expiryDate ASC`)
    .all(clinicId);
  return JSON.parse(JSON.stringify(rows)) as License[];
}

export function updateLicense(
  id: string,
  data: Partial<{ name: string; expiryDate: string } & Record<LicenseOptionalField, string | null>>,
  actor?: { id: string; name: string } | null
): void {
  if (data.authority === null) data = { ...data, authority: "Other" };
  const fields = Object.keys(data);
  if (fields.length === 0) return;

  // Diff against the current row before writing, so the history
  // entry only lists fields whose value actually changed — a PATCH
  // that resends a field's existing value shouldn't show up as a
  // change in the timeline.
  const before = getLicenseById(id);
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  if (before) {
    for (const f of fields) {
      const from = (before as unknown as Record<string, unknown>)[f];
      const to = (data as Record<string, unknown>)[f];
      if (from !== to) changes[f] = { from, to };
    }
  }

  const setClause = fields.map((f) => `${f} = ?`).join(", ");
  const values = fields.map((f) => (data as Record<string, unknown>)[f]);
  // A new expiry date starts a fresh reminder countdown, same as
  // renewLicense below. Otherwise moving a date out (e.g. fixing a
  // typo) would leave the old reminder flags set and skip emails.
  const resetReminders =
    "expiryDate" in changes
      ? ", reminded90 = 0, reminded60 = 0, reminded30 = 0, reminded7 = 0, remindedExpired = 0, overdueRemindersSent = 0"
      : "";
  db.prepare(
    `UPDATE licenses SET ${setClause}, updatedAt = datetime('now')${resetReminders} WHERE id = ?`
  ).run(...(values as (string | number | null)[]), id);

  if (Object.keys(changes).length > 0) {
    recordLicenseHistory(id, "updated", changes, actor);
  }
}

// Renewing a license means: give it a new expiry date and clear the
// 90/60/30/7-day and expired reminder flags so the email reminder script treats
// it as a fresh countdown instead of thinking those reminders were
// already sent for the old expiry date.
export function renewLicense(
  id: string,
  newExpiryDate: string,
  actor?: { id: string; name: string } | null
): void {
  const before = getLicenseById(id);
  db.prepare(
    `UPDATE licenses
     SET expiryDate = ?, updatedAt = datetime('now'),
         reminded90 = 0, reminded60 = 0, reminded30 = 0, reminded7 = 0,
         remindedExpired = 0, overdueRemindersSent = 0,
         cpdCycleStart = CASE WHEN typeKey = 'staff_credential' THEN ? ELSE cpdCycleStart END
     WHERE id = ?`
  ).run(newExpiryDate, before?.expiryDate?.slice(0, 10) ?? null, id);

  recordLicenseHistory(
    id,
    "renewed",
    { expiryDate: { from: before?.expiryDate ?? null, to: newExpiryDate } },
    actor
  );

  // A new expiry date closes any renewal that was being tracked.
  const open = getOpenRenewal(id);
  if (open) updateRenewal(open, { stage: "completed" }, actor);
}

export function deleteLicense(id: string): void {
  db.prepare(`DELETE FROM licenses WHERE id = ?`).run(id);
}

// ---------- CPD entries (staff credentials) ----------

export interface CpdEntry {
  id: string;
  licenseId: string;
  clinicId: string;
  activityDate: string;
  title: string;
  provider: string | null;
  points: number;
  inSpecialty: number;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
}

export function getCpdEntries(licenseId: string): CpdEntry[] {
  const rows = db
    .prepare(`SELECT * FROM cpd_entries WHERE licenseId = ? ORDER BY activityDate DESC, createdAt DESC`)
    .all(licenseId);
  return JSON.parse(JSON.stringify(rows)) as CpdEntry[];
}

export function getCpdEntry(id: string): CpdEntry | undefined {
  const row = db.prepare(`SELECT * FROM cpd_entries WHERE id = ?`).get(id);
  return row ? (JSON.parse(JSON.stringify(row)) as CpdEntry) : undefined;
}

export function createCpdEntry(data: {
  licenseId: string;
  clinicId: string;
  activityDate: string;
  title: string;
  provider: string | null;
  points: number;
  inSpecialty: boolean;
  actor?: { id: string; name: string } | null;
}): CpdEntry {
  const id = randomUUID();
  // Entry and its history event commit together.
  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO cpd_entries (id, licenseId, clinicId, activityDate, title, provider, points, inSpecialty, createdBy, createdByName)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      data.licenseId,
      data.clinicId,
      data.activityDate,
      data.title,
      data.provider,
      data.points,
      data.inSpecialty ? 1 : 0,
      data.actor?.id ?? null,
      data.actor?.name ?? null
    );
    recordLicenseHistory(
      data.licenseId,
      "cpd_added",
      { cpd: { from: null, to: `${data.title} (${data.points} points)` } },
      data.actor
    );
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return getCpdEntry(id)!;
}

export function deleteCpdEntry(entry: CpdEntry, actor?: { id: string; name: string } | null): void {
  db.exec("BEGIN");
  try {
    db.prepare(`DELETE FROM cpd_entries WHERE id = ?`).run(entry.id);
    recordLicenseHistory(
      entry.licenseId,
      "cpd_removed",
      { cpd: { from: `${entry.title} (${entry.points} points)`, to: null } },
      actor
    );
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

// ---------- Phase 1.7: category types ----------

export interface UserCategoryType {
  id: number;
  clinicId: string;
  typeKey: string;
  enabled: number;
  createdAt: string;
}

// Replace this clinic's enabled type set with exactly `typeKeys`.
// Used both at onboarding (first save) and later from the settings
// page (adding/removing enabled types), so it's idempotent: existing
// rows are upserted rather than duplicated, and any enabled row not
// in the new list is disabled (not deleted, so history/data under
// that type isn't orphaned if the user re-enables it later).
export function setEnabledCategoryTypes(clinicId: string, typeKeys: string[]): void {
  db.exec("BEGIN");
  try {
    db.prepare(`UPDATE user_category_types SET enabled = 0 WHERE clinicId = ?`).run(clinicId);
    for (const typeKey of typeKeys) {
      db.prepare(
        `INSERT INTO user_category_types (clinicId, typeKey, enabled)
         VALUES (?, ?, 1)
         ON CONFLICT (clinicId, typeKey) DO UPDATE SET enabled = 1`
      ).run(clinicId, typeKey);
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function getEnabledCategoryTypeKeys(clinicId: string): string[] {
  const rows = db
    .prepare(`SELECT typeKey FROM user_category_types WHERE clinicId = ? AND enabled = 1`)
    .all(clinicId) as { typeKey: string }[];
  return rows.map((r) => r.typeKey);
}

// Whether this clinic has completed the onboarding step at all (has
// any row, enabled or not). Used to decide whether to redirect a
// freshly logged-in clinic to /onboarding.
export function hasCompletedCategoryOnboarding(clinicId: string): boolean {
  const row = db
    .prepare(`SELECT id FROM user_category_types WHERE clinicId = ? LIMIT 1`)
    .get(clinicId);
  return !!row;
}

// ---------- Phase 1.7: user-named categories ----------

export interface Category {
  id: string;
  clinicId: string;
  typeKey: string;
  name: string;
  createdAt: string;
}

export function createCategory(data: { clinicId: string; typeKey: string; name: string }): Category {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO categories (id, clinicId, typeKey, name) VALUES (?, ?, ?, ?)`
  ).run(id, data.clinicId, data.typeKey, data.name);
  return getCategoryById(id)!;
}

export function getCategoryById(id: string): Category | undefined {
  const row = db.prepare(`SELECT * FROM categories WHERE id = ?`).get(id);
  return row ? (JSON.parse(JSON.stringify(row)) as Category) : undefined;
}

export function getCategoriesForClinic(clinicId: string): Category[] {
  const rows = db
    .prepare(`SELECT * FROM categories WHERE clinicId = ? ORDER BY createdAt ASC`)
    .all(clinicId);
  return JSON.parse(JSON.stringify(rows)) as Category[];
}

export function deleteCategory(id: string): void {
  db.prepare(`DELETE FROM categories WHERE id = ?`).run(id);
}
// ---------- License documents ----------
// Metadata only — the bytes live on disk via lib/storage.ts.

export interface LicenseDocument {
  id: string;
  licenseId: string;
  clinicId: string;
  fileName: string;
  mimeType: string;
  size: number;
  kind: string; // 'license' | 'receipt' | 'approval' | 'other'
  uploadedBy: string | null;
  uploadedByName: string | null;
  createdAt: string;
}

export const DOCUMENT_KINDS = ["license", "receipt", "approval", "other"] as const;

export function createLicenseDocument(data: {
  id: string;
  licenseId: string;
  clinicId: string;
  fileName: string;
  mimeType: string;
  size: number;
  kind: string;
  actor?: { id: string; name: string } | null;
}): LicenseDocument {
  db.prepare(
    `INSERT INTO license_documents (id, licenseId, clinicId, fileName, mimeType, size, kind, uploadedBy, uploadedByName)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    data.id,
    data.licenseId,
    data.clinicId,
    data.fileName,
    data.mimeType,
    data.size,
    data.kind,
    data.actor?.id ?? null,
    data.actor?.name ?? null
  );
  recordLicenseHistory(
    data.licenseId,
    "document_added",
    { document: { from: null, to: data.fileName } },
    data.actor
  );
  return getLicenseDocument(data.id)!;
}

export function getLicenseDocument(id: string): LicenseDocument | undefined {
  const row = db.prepare(`SELECT * FROM license_documents WHERE id = ?`).get(id);
  return row ? (JSON.parse(JSON.stringify(row)) as LicenseDocument) : undefined;
}

export function getLicenseDocuments(licenseId: string): LicenseDocument[] {
  const rows = db
    .prepare(`SELECT * FROM license_documents WHERE licenseId = ? ORDER BY createdAt DESC`)
    .all(licenseId);
  return JSON.parse(JSON.stringify(rows)) as LicenseDocument[];
}

// All document ids for a clinic's item — used to clean files off disk
// before the item row (and, by cascade, these rows) is deleted.
export function getLicenseDocumentIds(licenseId: string): string[] {
  const rows = db
    .prepare(`SELECT id FROM license_documents WHERE licenseId = ?`)
    .all(licenseId) as { id: string }[];
  return rows.map((r) => r.id);
}

export function deleteLicenseDocument(
  doc: LicenseDocument,
  actor?: { id: string; name: string } | null
): void {
  db.prepare(`DELETE FROM license_documents WHERE id = ?`).run(doc.id);
  recordLicenseHistory(
    doc.licenseId,
    "document_removed",
    { document: { from: doc.fileName, to: null } },
    actor
  );
}

// ---------- Renewal progress ----------
// Stages run in this order. 'completed' is reached by giving the item
// its new expiry date (which also calls renewLicense); 'cancelled'
// closes an open renewal without renewing.

export const RENEWAL_STAGES = ["preparing", "submitted", "paid", "approved", "completed"] as const;
export type RenewalStage = (typeof RENEWAL_STAGES)[number] | "cancelled";

export interface Renewal {
  id: string;
  licenseId: string;
  clinicId: string;
  stage: RenewalStage;
  checklist: string; // JSON number[]
  applicationRef: string | null;
  feeAmount: string | null;
  notes: string | null;
  startedBy: string | null;
  startedByName: string | null;
  submittedAt: string | null;
  paidAt: string | null;
  approvedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function getRenewalById(id: string): Renewal | undefined {
  const row = db.prepare(`SELECT * FROM renewals WHERE id = ?`).get(id);
  return row ? (JSON.parse(JSON.stringify(row)) as Renewal) : undefined;
}

export function getOpenRenewal(licenseId: string): Renewal | undefined {
  const row = db
    .prepare(
      `SELECT * FROM renewals
       WHERE licenseId = ? AND stage NOT IN ('completed', 'cancelled')
       ORDER BY createdAt DESC LIMIT 1`
    )
    .get(licenseId);
  return row ? (JSON.parse(JSON.stringify(row)) as Renewal) : undefined;
}

export function getRenewalsForLicense(licenseId: string): Renewal[] {
  const rows = db
    .prepare(`SELECT * FROM renewals WHERE licenseId = ? ORDER BY createdAt DESC`)
    .all(licenseId);
  return JSON.parse(JSON.stringify(rows)) as Renewal[];
}

// Open renewals for every item at a clinic, keyed by licenseId — for
// the dashboard and the weekly digest.
export function getOpenRenewalsForClinic(clinicId: string): Record<string, Renewal> {
  const rows = db
    .prepare(
      `SELECT * FROM renewals
       WHERE clinicId = ? AND stage NOT IN ('completed', 'cancelled')
       ORDER BY createdAt ASC`
    )
    .all(clinicId);
  const list = JSON.parse(JSON.stringify(rows)) as Renewal[];
  const byLicense: Record<string, Renewal> = {};
  for (const r of list) byLicense[r.licenseId] = r;
  return byLicense;
}

// Most recent fee entered on any renewal of each item at a clinic,
// keyed by licenseId. Used to estimate late-renewal fines.
export function getLatestFeesForClinic(clinicId: string): Record<string, string> {
  const rows = db
    .prepare(
      `SELECT licenseId, feeAmount FROM renewals
       WHERE clinicId = ? AND feeAmount IS NOT NULL AND trim(feeAmount) != ''
       ORDER BY createdAt ASC`
    )
    .all(clinicId) as { licenseId: string; feeAmount: string }[];
  const byLicense: Record<string, string> = {};
  for (const r of rows) byLicense[r.licenseId] = r.feeAmount;
  return byLicense;
}

export function startRenewal(
  license: { id: string; clinicId: string },
  actor?: { id: string; name: string } | null
): Renewal {
  const existing = getOpenRenewal(license.id);
  if (existing) return existing;
  const id = randomUUID();
  db.prepare(
    `INSERT INTO renewals (id, licenseId, clinicId, startedBy, startedByName) VALUES (?, ?, ?, ?, ?)`
  ).run(id, license.id, license.clinicId, actor?.id ?? null, actor?.name ?? null);
  recordLicenseHistory(license.id, "renewal", { stage: { from: null, to: "preparing" } }, actor);
  return getRenewalById(id)!;
}

const STAGE_TIMESTAMP: Partial<Record<RenewalStage, keyof Renewal>> = {
  submitted: "submittedAt",
  paid: "paidAt",
  approved: "approvedAt",
  completed: "completedAt",
  cancelled: "cancelledAt",
};

// Applies a partial update to an open renewal. Moving to a later
// stage stamps every stage it passes that hasn't been stamped yet
// (jumping straight to 'approved' also marks submitted + paid), and
// moving back clears the stamps of the stages it un-does, so the
// timeline always matches the current stage.
export function updateRenewal(
  renewal: Renewal,
  data: {
    stage?: RenewalStage;
    checklist?: number[];
    applicationRef?: string | null;
    feeAmount?: string | null;
    notes?: string | null;
  },
  actor?: { id: string; name: string } | null
): Renewal {
  const sets: string[] = [];
  const values: (string | null)[] = [];

  if (data.checklist) {
    sets.push("checklist = ?");
    values.push(JSON.stringify([...new Set(data.checklist)].sort((a, b) => a - b)));
  }
  for (const key of ["applicationRef", "feeAmount", "notes"] as const) {
    if (data[key] !== undefined) {
      sets.push(`${key} = ?`);
      values.push(data[key] ? String(data[key]) : null);
    }
  }

  if (data.stage && data.stage !== renewal.stage) {
    sets.push("stage = ?");
    values.push(data.stage);
    if (data.stage === "cancelled") {
      sets.push("cancelledAt = datetime('now')");
    } else {
      const target = RENEWAL_STAGES.indexOf(data.stage);
      RENEWAL_STAGES.forEach((stage, i) => {
        const column = STAGE_TIMESTAMP[stage];
        if (!column) return;
        if (i <= target && !renewal[column]) sets.push(`${column} = datetime('now')`);
        if (i > target && renewal[column]) sets.push(`${column} = NULL`);
      });
    }
    recordLicenseHistory(
      renewal.licenseId,
      "renewal",
      { stage: { from: renewal.stage, to: data.stage } },
      actor
    );
  }

  if (sets.length > 0) {
    db.prepare(`UPDATE renewals SET ${sets.join(", ")}, updatedAt = datetime('now') WHERE id = ?`).run(
      ...values,
      renewal.id
    );
  }
  return getRenewalById(renewal.id)!;
}

// ---------- Weekly digest ----------

export interface DigestRecipient {
  id: string;
  name: string;
  email: string;
}

export function getClinicsForDigest(): Clinic[] {
  const rows = db
    .prepare(
      `SELECT c.* FROM clinics c
       WHERE EXISTS (SELECT 1 FROM users u WHERE u.clinicId = c.id AND u.weeklyDigest = 1)`
    )
    .all();
  return JSON.parse(JSON.stringify(rows)) as Clinic[];
}

export function getDigestRecipients(clinicId: string): DigestRecipient[] {
  const rows = db
    .prepare(`SELECT id, name, email FROM users WHERE clinicId = ? AND weeklyDigest = 1 ORDER BY createdAt ASC`)
    .all(clinicId);
  return JSON.parse(JSON.stringify(rows)) as DigestRecipient[];
}

export function getUserWeeklyDigest(userId: string): boolean {
  const row = db.prepare(`SELECT weeklyDigest FROM users WHERE id = ?`).get(userId) as
    | { weeklyDigest: number }
    | undefined;
  return row ? row.weeklyDigest === 1 : false;
}

export function setUserWeeklyDigest(userId: string, enabled: boolean): void {
  db.prepare(`UPDATE users SET weeklyDigest = ? WHERE id = ?`).run(enabled ? 1 : 0, userId);
}
