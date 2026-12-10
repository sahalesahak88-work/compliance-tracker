// Session checks: removed teammates and password changes/resets must
// end existing sessions, and clinic-only routes must still confirm the
// token's user.
//
// lib/db.ts opens dev.db in the current working directory, so each run
// switches into a fresh temp folder before importing it.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import jwt from "jsonwebtoken";
import { NextRequest } from "next/server";

type Models = typeof import("@/lib/models");
type Session = typeof import("@/lib/session");
type Auth = typeof import("@/lib/auth");
type Db = typeof import("@/lib/db").default;

let models: Models;
let session: Session;
let auth: Auth;
let db: Db;
let tmpDir: string;
const originalCwd = process.cwd();

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "compliance-tracker-session-"));
  process.chdir(tmpDir);
  models = await import("@/lib/models");
  session = await import("@/lib/session");
  auth = await import("@/lib/auth");
  db = (await import("@/lib/db")).default;
});

afterAll(() => {
  db.close();
  process.chdir(originalCwd);
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function newClinicWithUser(role: "owner" | "admin" | "member" = "owner") {
  const clinic = models.createClinic({
    name: "Clinic",
    authority: "DHA",
    email: `c${Math.random()}@example.com`,
    hashedPassword: "x",
  });
  const user = models.createUser({
    clinicId: clinic.id,
    name: "Teammate",
    email: `u${Math.random()}@example.com`,
    hashedPassword: "x",
    role,
  });
  return { clinic, user };
}

function tokenFor(user: { clinicId: string; id: string; sessionVersion: number }) {
  return auth.createToken(user.clinicId, user.id, user.sessionVersion);
}

function requestWith(token: string) {
  return new NextRequest("http://localhost/api/licenses", {
    headers: { cookie: `token=${token}` },
  });
}

describe("resolveSessionToken", () => {
  it("accepts a fresh token for an existing user", () => {
    const { clinic, user } = newClinicWithUser();
    const resolved = session.resolveSessionToken(tokenFor(user));
    expect(resolved?.user.id).toBe(user.id);
    expect(resolved?.clinic.id).toBe(clinic.id);
  });

  it("rejects missing and garbage tokens", () => {
    expect(session.resolveSessionToken(undefined)).toBeNull();
    expect(session.resolveSessionToken("not-a-jwt")).toBeNull();
  });

  it("rejects a removed teammate's token straight away", () => {
    const { user } = newClinicWithUser("member");
    const token = tokenFor(user);
    models.deleteUser(user.id);
    expect(session.resolveSessionToken(token)).toBeNull();
    expect(session.getAuthenticatedClinic(requestWith(token))).toBeNull();
    expect(session.getAuthenticatedUser(requestWith(token))).toBeNull();
  });

  it("rejects old tokens after a password change or reset", () => {
    const { user } = newClinicWithUser();
    const oldToken = tokenFor(user);
    models.updateUserPassword(user.id, "new-hash");
    const updated = models.getUserById(user.id)!;
    expect(updated.sessionVersion).toBe(user.sessionVersion + 1);
    expect(session.resolveSessionToken(oldToken)).toBeNull();
    expect(session.getAuthenticatedClinic(requestWith(oldToken))).toBeNull();
    // A token issued after the change works.
    expect(session.resolveSessionToken(tokenFor(updated))?.user.id).toBe(user.id);
  });

  it("rejects a token whose clinic does not match the user's clinic", () => {
    const { user } = newClinicWithUser();
    const { clinic: other } = newClinicWithUser();
    const token = auth.createToken(other.id, user.id, user.sessionVersion);
    expect(session.resolveSessionToken(token)).toBeNull();
    expect(session.getAuthenticatedClinic(requestWith(token))).toBeNull();
  });

  it("rejects old tokens with no userId", () => {
    const { clinic } = newClinicWithUser();
    const token = jwt.sign(
      { clinicId: clinic.id },
      "dev-only-insecure-secret-do-not-use-in-production",
      { algorithm: "HS256", expiresIn: 60 }
    );
    expect(session.resolveSessionToken(token)).toBeNull();
  });

  it("treats tokens without a version as version 0", () => {
    const { user } = newClinicWithUser();
    const token = jwt.sign(
      { clinicId: user.clinicId, userId: user.id },
      "dev-only-insecure-secret-do-not-use-in-production",
      { algorithm: "HS256", expiresIn: 60 }
    );
    expect(session.resolveSessionToken(token)?.user.id).toBe(user.id);
    models.updateUserPassword(user.id, "new-hash");
    expect(session.resolveSessionToken(token)).toBeNull();
  });
});
