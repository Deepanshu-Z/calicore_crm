import { NextResponse } from "next/server";
import { syncExpiredMemberships } from "@/lib/gym-queries";

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  const expected = process.env.CRON_SECRET;

  if (expected && authHeader !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const updatedCount = await syncExpiredMemberships();
  return NextResponse.json({
    ok: true,
    expiredUpdated: updatedCount,
    syncedAt: new Date().toISOString(),
  });
}

export async function GET(request: Request) {
  return POST(request);
}
