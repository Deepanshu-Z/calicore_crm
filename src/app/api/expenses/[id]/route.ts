import { NextResponse } from "next/server";
import { startOfDay } from "date-fns";
import { prisma } from "@/lib/prisma";
import { requireAdmin, serverError, validationError } from "@/lib/api-auth";
import { expenseSchema } from "@/lib/validations";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const { id } = await context.params;
    const parsed = expenseSchema.safeParse(await request.json());
    if (!parsed.success) return validationError(parsed.error.issues[0]?.message);
    const d = parsed.data;

    const existing = await prisma.expense.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Expense not found" }, { status: 404 });

    await prisma.expense.update({
      where: { id },
      data: {
        name: d.name,
        category: d.category,
        amount: d.amount,
        expenseDate: startOfDay(new Date(d.expenseDate)),
        status: d.status,
        paymentMode: d.status === "paid" ? d.paymentMode ?? null : null,
        description: d.description || null,
      },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError("PATCH /api/expenses/[id]", err, "Failed to update expense");
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const { id } = await context.params;
    const existing = await prisma.expense.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Expense not found" }, { status: 404 });
    await prisma.expense.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError("DELETE /api/expenses/[id]", err, "Failed to delete expense");
  }
}
