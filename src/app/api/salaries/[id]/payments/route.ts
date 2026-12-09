import { NextResponse } from "next/server";
import { isAfter, startOfDay } from "date-fns";
import { prisma } from "@/lib/prisma";
import { requireAdmin, serverError, validationError } from "@/lib/api-auth";
import { salaryPaymentSchema } from "@/lib/validations";
import { roundMoney } from "@/lib/constants";
import { formatCurrency } from "@/lib/utils";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { session, error } = await requireAdmin();
  if (error) return error;

  try {
    const { id } = await context.params;
    const parsed = salaryPaymentSchema.safeParse(await request.json());
    if (!parsed.success) return validationError(parsed.error.issues[0]?.message);

    const record = await prisma.salaryRecord.findUnique({
      where: { id },
      include: { payments: { select: { amount: true } } },
    });
    if (!record) return NextResponse.json({ error: "Salary record not found" }, { status: 404 });

    const paid = record.payments.reduce((s, p) => s + Number(p.amount), 0);
    const remaining = roundMoney(Math.max(0, Number(record.totalSalary) - paid));
    if (remaining <= 0) return validationError("This month's salary is already fully paid.");
    if (parsed.data.amount > remaining + 0.001) {
      return validationError(`Payment exceeds the remaining salary of ${formatCurrency(remaining)}.`);
    }

    const paymentDate = startOfDay(new Date(parsed.data.paymentDate));
    if (isAfter(paymentDate, startOfDay(new Date()))) {
      return validationError("Payment date cannot be in the future.");
    }

    await prisma.salaryPayment.create({
      data: {
        salaryRecordId: record.id,
        amount: parsed.data.amount,
        paymentDate,
        paymentMode: parsed.data.paymentMode,
        note: parsed.data.note || null,
        createdBy: session.userId,
      },
    });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    return serverError("POST /api/salaries/[id]/payments", err, "Failed to record salary payment");
  }
}
