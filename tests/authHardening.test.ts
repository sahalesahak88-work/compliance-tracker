// Login/signup hardening: rate-limit key uses the proxy-added
// x-forwarded-for hop, signup enforces an 8-character password,
// stores emails lowercase and is rate limited per IP.
//
// lib/db.ts opens dev.db in the current working directory, so each run
// switches into a fresh temp folder before importing it.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { NextRequest } from "next/server";
import { getClientIp } from "@/lib/rateLimit";

type Models = typeof import("@/lib/models");
type SignupRoute = typeof import("@/app/api/signup/route");

let models: Models;
let signup: SignupRoute;
let tmpDir: string;
const originalCwd = process.cwd();

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "compliance-tracker-auth-"));
  process.chdir(tmpDir);
  models = await import("@/lib/models");
  signup = await import("@/app/api/signup/route");
});

afterAll(() => {
  process.chdir(originalCwd);
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function req(headers: Record<string, string>, body?: unknown) {
  return new NextRequest("http://localhost/api/signup", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("getClientIp", () => {
  it("uses the last x-forwarded-for hop, not the client-supplied first one", () => {
    expect(getClientIp(req({ "x-forwarded-for": "1.1.1.1, 2.2.2.2, 9.9.9.9" }))).toBe("9.9.9.9");
    expect(getClientIp(req({ "x-forwarded-for": " 9.9.9.9 " }))).toBe("9.9.9.9");
    expect(getClientIp(req({ "x-forwarded-for": "1.1.1.1, " }))).toBe("1.1.1.1");
  });

  it("falls back to x-real-ip, then unknown", () => {
    expect(getClientIp(req({ "x-real-ip": "8.8.8.8" }))).toBe("8.8.8.8");
    expect(getClientIp(req({}))).toBe("unknown");
  });
});

describe("POST /api/signup", () => {
  const base = { name: "Clinic", authority: "DHA", password: "longenough" };

  it("rejects passwords shorter than 8 characters", async () => {
    const res = await signup.POST(
      req({ "x-forwarded-for": "10.0.0.1" }, { ...base, email: "a@example.com", password: "short7!" })
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/at least 8/);
  });

  it("stores the email lowercase and blocks a case-variant duplicate", async () => {
    const res = await signup.POST(
      req({ "x-forwarded-for": "10.0.0.2" }, { ...base, email: "  Owner@Example.COM " })
    );
    expect(res.status).toBe(200);
    expect(models.getUserByEmail("owner@example.com")?.email).toBe("owner@example.com");
    // Lookups ignore case, so login with the original casing still works.
    expect(models.getUserByEmail("OWNER@example.com")).toBeDefined();

    const dup = await signup.POST(
      req({ "x-forwarded-for": "10.0.0.2" }, { ...base, email: "OWNER@example.com" })
    );
    expect(dup.status).toBe(409);
  });

  it("rate limits signups per IP", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await signup.POST(
        req({ "x-forwarded-for": "spoofed, 10.0.0.3" }, { ...base, email: `rl${i}@example.com` })
      );
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 5).every((s) => s !== 429)).toBe(true);
    expect(statuses[5]).toBe(429);
  });
});
