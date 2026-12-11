import { NextResponse } from "next/server";
import { requireSession, serverError } from "@/lib/api-auth";
import { getStudentAnalytics, parseAnalyticsFilters } from "@/lib/student-insights";

export async function GET(request: Request) {
  const { error } = await requireSession();
  if (error) return error;

  try {
    const filters = parseAnalyticsFilters(new URL(request.url).searchParams);
    return NextResponse.json(await getStudentAnalytics(filters));
  } catch (err) {
    return serverError("GET /api/student-analytics", err, "Failed to load student analytics");
  }
}
