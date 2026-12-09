import { NextResponse } from "next/server";
import { startOfDay } from "date-fns";
import { prisma } from "@/lib/prisma";
import { requireSession, serverError, validationError } from "@/lib/api-auth";
import { expenseSchema } from "@/lib/validations";
import { currentMonthKey, getExpenses, isValidMonthKey } from "@/lib/finance";

export async function GET(request: Request) {
  const { error } = await requireSession();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const monthParam = searchParams.get("month");
  const month = isValidMonthKey(monthParam) ? monthParam : currentMonthKey();

  try {
    const data = await getExpenses({
      month,
      category: searchParams.get("category") ?? undefined,
      status: searchParams.get("status") ?? undefined,
    });
    return NextResponse.json(data);
  } catch (err) {
    return serverError("GET /api/expenses", err, "Failed to load expenses");
  }
}

export async function POST(request: Request) {
  const { session, error } = await requireSession();
  if (error) return error;

  try {
    const parsed = expenseSchema.safeParse(await request.json());
    if (!parsed.success) return validationError(parsed.error.issues[0]?.message);
    const d = parsed.data;

    const expense = await prisma.expense.create({
      data: {
        name: d.name,
        category: d.category,
        amount: d.amount,
        expenseDate: startOfDay(new Date(d.expenseDate)),
        status: d.status,
        paymentMode: d.status === "paid" ? d.paymentMode ?? null : null,
        description: d.description || null,
        createdBy: session.userId,
      },
    });
    return NextResponse.json({ id: expense.id }, { status: 201 });
  } catch (err) {
    return serverError("POST /api/expenses", err, "Failed to add expense");
  }
}
