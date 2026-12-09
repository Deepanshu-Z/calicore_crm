import { NextResponse } from "next/server";
import { requireAdmin, serverError } from "@/lib/api-auth";
import { getEmployeeSalaryHistory } from "@/lib/finance";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdmin();
  if (error) return error;
  try {
    const { id } = await context.params;
    return NextResponse.json({ history: await getEmployeeSalaryHistory(id) });
  } catch (err) {
    return serverError("GET /api/staff/[id]/salaries", err, "Failed to load salary history");
  }
}
