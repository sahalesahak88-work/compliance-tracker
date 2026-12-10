// Railway healthcheck. Opens the database and runs a query, so a
// deployment that can't read its database never receives traffic.
import db from "@/lib/db";

export const dynamic = "force-dynamic";

export function GET() {
  try {
    db.prepare("SELECT 1").get();
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
