import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedClinic, getRequestActor } from "@/lib/session";
import {
  getLicenseById,
  getOpenRenewal,
  getRenewalsForLicense,
  startRenewal,
  updateRenewal,
  renewLicense,
  RENEWAL_STAGES,
  type RenewalStage,
} from "@/lib/models";
import { getChecklistFor } from "@/lib/renewalChecklists";

// Renewal progress for one item:
//   GET   -> { open, past, checklist }
//   POST  -> start tracking a renewal (no-op if one is already open)
//   PATCH -> tick checklist items, set application ref / fee / notes,
//            or move the stage. Moving to "completed" needs the new
//            expiryDate and renews the item in the same step.

type Params = { params: Promise<{ id: string }> };

async function loadLicense(req: NextRequest, { params }: Params) {
  const clinic = getAuthenticatedClinic(req);
  if (!clinic) return { error: NextResponse.json({ error: "Not authenticated." }, { status: 401 }) };
  const { id } = await params;
  const license = getLicenseById(id);
  if (!license || license.clinicId !== clinic.id) {
    return { error: NextResponse.json({ error: "License not found." }, { status: 404 }) };
  }
  return { license };
}

function payload(licenseId: string, typeKey: string) {
  const all = getRenewalsForLicense(licenseId);
  const open = all.find((r) => r.stage !== "completed" && r.stage !== "cancelled") ?? null;
  return {
    open,
    past: all.filter((r) => r !== open),
    checklist: getChecklistFor(typeKey),
  };
}

export async function GET(req: NextRequest, ctx: Params) {
  const { license, error } = await loadLicense(req, ctx);
  if (error) return error;
  return NextResponse.json(payload(license.id, license.typeKey));
}

export async function POST(req: NextRequest, ctx: Params) {
  const { license, error } = await loadLicense(req, ctx);
  if (error) return error;
  startRenewal(license, getRequestActor(req));
  return NextResponse.json(payload(license.id, license.typeKey), { status: 201 });
}

const VALID_STAGES: string[] = [...RENEWAL_STAGES, "cancelled"];

export async function PATCH(req: NextRequest, ctx: Params) {
  const { license, error } = await loadLicense(req, ctx);
  if (error) return error;

  const open = getOpenRenewal(license.id);
  if (!open) {
    return NextResponse.json({ error: "No renewal in progress. Start one first." }, { status: 409 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const actor = getRequestActor(req);
  const update: Parameters<typeof updateRenewal>[1] = {};

  if (body.checklist !== undefined) {
    const size = getChecklistFor(license.typeKey).length;
    if (
      !Array.isArray(body.checklist) ||
      !body.checklist.every((i) => Number.isInteger(i) && i >= 0 && i < size)
    ) {
      return NextResponse.json({ error: "Invalid checklist." }, { status: 400 });
    }
    update.checklist = body.checklist as number[];
  }

  for (const key of ["applicationRef", "feeAmount", "notes"] as const) {
    const value = body[key];
    if (value === undefined) continue;
    if (value !== null && typeof value !== "string") {
      return NextResponse.json({ error: `Invalid ${key}.` }, { status: 400 });
    }
    update[key] = typeof value === "string" ? value.trim().slice(0, 500) || null : null;
  }

  if (body.stage !== undefined) {
    if (typeof body.stage !== "string" || !VALID_STAGES.includes(body.stage)) {
      return NextResponse.json({ error: "Invalid stage." }, { status: 400 });
    }
    if (body.stage === "completed") {
      const expiryDate = body.expiryDate;
      if (typeof expiryDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate) || Number.isNaN(new Date(expiryDate).getTime())) {
        return NextResponse.json({ error: "A valid new expiry date is required to complete the renewal." }, { status: 400 });
      }
      // Save any other fields first, then renewLicense sets the new
      // expiry, resets reminders and closes this renewal.
      updateRenewal(open, update, actor);
      renewLicense(license.id, expiryDate, actor);
      return NextResponse.json({ ...payload(license.id, license.typeKey), license: getLicenseById(license.id) });
    }
    update.stage = body.stage as RenewalStage;
  }

  updateRenewal(open, update, actor);
  return NextResponse.json(payload(license.id, license.typeKey));
}
