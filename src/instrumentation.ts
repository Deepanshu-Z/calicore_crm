export async function register() {
  // Start the background expiry-alert scheduler only on the Node.js server runtime,
  // and never during `next build`.
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    const { startScheduler } = await import("@/lib/scheduler");
    startScheduler();
  }
}
