import { NextRequest, NextResponse } from "next/server";
import { getRequestActor, requireUser } from "@/lib/session";
import { createLicenses } from "@/lib/models";
import { EMIRATES, getStarterLicenses, type Emirate } from "@/lib/starterLicenses";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Adds the starter-list items a clinic ticked. Names and authorities
// come from the server-side list, not the request, so only keys and
// dates are trusted from the client.
export async function POST(req: NextRequest) {
  const auth = requireUser(req);
  if (auth instanceof NextResponse) return auth;
  const { clinic } = auth;

  const body = await req.json().catch(() => null);
  const emirate = body?.emirate as Emirate;
  const items: unknown = body?.items;
  if (!EMIRATES.includes(emirate) || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: "Pick at least one item." }, { status: 400 });
  }

  const catalogue = new Map(getStarterLicenses(clinic.authority, emirate).map((i) => [i.key, i]));
  const rows = [];
  for (const raw of items) {
    const key = typeof raw?.key === "string" ? raw.key : "";
    const expiryDate = typeof raw?.expiryDate === "string" ? raw.expiryDate : "";
    const item = catalogue.get(key);
    if (!item) {
      return NextResponse.json({ error: `Unknown item "${key}".` }, { status: 400 });
    }
    if (!ISO_DATE.test(expiryDate)) {
      return NextResponse.json({ error: `Add an expiry date for ${item.name}.` }, { status: 400 });
    }
    rows.push({
      name: item.name,
      expiryDate,
      typeKey: "license_permit",
      category: "Facility",
      authority: item.authority,
    });
  }

  const created = createLicenses(clinic.id, rows, getRequestActor(req));
  return NextResponse.json({ created: created.length });
}
