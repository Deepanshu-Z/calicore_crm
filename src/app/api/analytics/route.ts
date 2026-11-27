import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { DateRangePreset, getAnalyticsData } from "@/lib/gym-queries";

export async function GET(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const preset = (searchParams.get("preset") ?? "30d") as DateRangePreset;
  const from = searchParams.get("from") ?? undefined;
  const to = searchParams.get("to") ?? undefined;

  try {
    const data = await getAnalyticsData(preset, from, to);
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/analytics error:", error);
    return NextResponse.json(
      { error: "Failed to load analytics" },
      { status: 500 }
    );
  }
}
