import { NextResponse } from "next/server";
import { requireSession, serverError } from "@/lib/api-auth";
import { getStudentsDataByExpiry } from "@/lib/gym-queries";
import { getStudentsMonthData } from "@/lib/student-insights";
import { currentMonthKey, isValidMonthKey } from "@/lib/finance";

export async function GET(request: Request) {
  const { error } = await requireSession();
  if (error) return error;

  const monthParam = new URL(request.url).searchParams.get("month");
  const month = isValidMonthKey(monthParam) ? monthParam : currentMonthKey();

  try {
    // Sequential on purpose: both sync expired memberships first.
    const lists = await getStudentsDataByExpiry();
    const monthly = await getStudentsMonthData(month);
    return NextResponse.json({ ...lists, monthly });
  } catch (err) {
    return serverError("GET /api/students-data", err, "Failed to load students data");
  }
}
