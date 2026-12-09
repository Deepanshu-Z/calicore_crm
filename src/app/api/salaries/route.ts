import { NextResponse } from "next/server";
import { requireAdmin, serverError, validationError } from "@/lib/api-auth";
import { generatePayrollSchema } from "@/lib/validations";
import {
  currentMonthKey,
  ensurePayrollForMonth,
  getSalarySheet,
  isValidMonthKey,
} from "@/lib/finance";

export async function GET(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const monthParam = new URL(request.url).searchParams.get("month");
  const month = isValidMonthKey(monthParam) ? monthParam : currentMonthKey();

  try {
    // The current month's sheet is created automatically; other months via POST.
    if (month === currentMonthKey()) await ensurePayrollForMonth(month);
    return NextResponse.json(await getSalarySheet(month));
  } catch (err) {
    return serverError("GET /api/salaries", err, "Failed to load salary sheet");
  }
}

/** Generates the salary sheet for a month (adds any active employee who is missing). */
export async function POST(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const parsed = generatePayrollSchema.safeParse(await request.json());
    if (!parsed.success) return validationError(parsed.error.issues[0]?.message);
    const created = await ensurePayrollForMonth(parsed.data.month);
    return NextResponse.json({ created, ...(await getSalarySheet(parsed.data.month)) });
  } catch (err) {
    return serverError("POST /api/salaries", err, "Failed to generate salary sheet");
  }
}
