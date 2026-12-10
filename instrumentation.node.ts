// Node-only startup checks, loaded from instrumentation.ts.
import { assertAuthConfig } from "./lib/auth";

// `next build` also loads server code with NODE_ENV=production; only
// enforce at real server startup.
if (process.env.NEXT_PHASE !== "phase-production-build") {
  try {
    assertAuthConfig();
  } catch (err) {
    // A thrown error here is only logged by Next and the server keeps
    // running; exit so a misconfigured deploy never goes live.
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
}
