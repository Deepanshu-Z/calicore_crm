import { NextResponse } from "next/server";
import { isSameDay, startOfDay } from "date-fns";
import { TransactionType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSession, serverError, validationError } from "@/lib/api-auth";
import { recordFeePaymentSchema } from "@/lib/validations";
import { summarizeFee } from "@/lib/fees";
import { formatCurrency } from "@/lib/utils";

/** Records a balance payment (installment) against a student's fee. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { session, error } = await requireSession();
  if (error) return error;

  try {
    const { id } = await context.params;
    const parsed = recordFeePaymentSchema.safeParse(await request.json());
    if (!parsed.success) return validationError(parsed.error.issues[0]?.message);

    const fee = await prisma.studentFee.findUnique({
      where: { id },
      include: { payments: { select: { amount: true, transactionDate: true } } },
    });
    if (!fee) return NextResponse.json({ error: "Fee record not found" }, { status: 404 });

    const { remaining } = summarizeFee(fee);
    if (remaining <= 0) {
      return validationError("This fee is already fully paid.");
    }
    if (parsed.data.amount > remaining + 0.001) {
      return validationError(`Payment exceeds the remaining balance of ${formatCurrency(remaining)}.`);
    }

    const now = new Date();
    const chosen = parsed.data.paymentDate ? startOfDay(new Date(parsed.data.paymentDate)) : now;
    if (chosen > now && !isSameDay(chosen, now)) {
      return validationError("Payment date cannot be in the future.");
    }
    // Keep the current time for same-day payments so ordering stays natural.
    const transactionDate = isSameDay(chosen, now) ? now : chosen;

    await prisma.transaction.create({
      data: {
        studentId: fee.studentId,
        membershipId: fee.membershipId,
        feeId: fee.id,
        amount: parsed.data.amount,
        paymentMethod: parsed.data.paymentMethod,
        type: TransactionType.installment,
        createdBy: session.userId,
        transactionDate,
      },
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    return serverError("POST /api/fees/[id]/payments", err, "Failed to record payment");
  }
}
