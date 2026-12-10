// Runs once when a Next.js server instance starts. Used here to fail
// fast if production is missing required auth config, instead of
// booting fine and then erroring on the first login.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation.node");
  }
}
