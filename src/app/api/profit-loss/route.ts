import { NextResponse } from "next/server";
import { requireAdmin, serverError } from "@/lib/api-auth";
import { currentMonthKey, ensurePayrollForMonth, getProfitLossYear } from "@/lib/finance";

export async function GET(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const yearParam = Number(new URL(request.url).searchParams.get("year"));
  const thisYear = new Date().getFullYear();
  const year = Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= thisYear + 1 ? yearParam : thisYear;

  try {
    await ensurePayrollForMonth(currentMonthKey());
    return NextResponse.json(await getProfitLossYear(year));
  } catch (err) {
    return serverError("GET /api/profit-loss", err, "Failed to load profit & loss");
  }
}
