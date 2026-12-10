import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedClinic } from "@/lib/session";
import { buildDigestForClinic, renderDigestHtml, digestSubject } from "@/lib/digest";

// Shows the logged-in clinic this week's digest email in the browser,
// exactly as it would be sent (Settings → Notifications → Preview).
export async function GET(req: NextRequest) {
  const clinic = getAuthenticatedClinic(req);
  if (!clinic) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }
  const digest = buildDigestForClinic(clinic);
  const appUrl = process.env.APP_URL || req.nextUrl.origin;
  const html = `<!doctype html><meta charset="utf-8"><title>${digestSubject(digest).replace(/[<&]/g, "")}</title>
    <body style="background:#f6f8f5;padding:24px">${renderDigestHtml(digest, appUrl)}</body>`;
  return new NextResponse(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
