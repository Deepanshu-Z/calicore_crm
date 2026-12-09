import { NextResponse } from "next/server";
import { requireAdmin, serverError } from "@/lib/api-auth";
import { runDailyJobs } from "@/lib/scheduler";

/** Runs the expiry check + WhatsApp alerts right now (alerts already sent are never repeated). */
export async function POST() {
  const { error } = await requireAdmin();
  if (error) return error;
  try {
    return NextResponse.json(await runDailyJobs());
  } catch (err) {
    return serverError("POST /api/notifications/run", err, "Failed to run expiry alerts");
  }
}
