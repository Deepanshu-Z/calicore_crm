import { NextResponse } from "next/server";
import { runDailyJobs } from "@/lib/scheduler";

/**
 * Daily automation endpoint for an external scheduler (e.g. Vercel Cron, cron-job.org).
 * Marks lapsed memberships expired, sends WhatsApp expiry alerts, and prepares this month's payroll.
 * Protected by `Authorization: Bearer $CRON_SECRET` when CRON_SECRET is set.
 */
export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  const expected = process.env.CRON_SECRET;

  if (expected && authHeader !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const result = await runDailyJobs();
  return NextResponse.json(result);
}

export async function GET(request: Request) {
  return POST(request);
}
