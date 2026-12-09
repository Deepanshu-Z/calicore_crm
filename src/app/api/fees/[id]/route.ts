import { NextResponse } from "next/server";
import { startOfDay } from "date-fns";
import { prisma } from "@/lib/prisma";
import { requireSession, serverError, validationError } from "@/lib/api-auth";
import { updateFeeSchema } from "@/lib/validations";
import { summarizeFee } from "@/lib/fees";
import { formatCurrency } from "@/lib/utils";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireSession();
  if (error) return error;

  try {
    const { id } = await context.params;
    const parsed = updateFeeSchema.safeParse(await request.json());
    if (!parsed.success) return validationError(parsed.error.issues[0]?.message);

    const fee = await prisma.studentFee.findUnique({
      where: { id },
      include: { payments: { select: { amount: true, transactionDate: true } } },
    });
    if (!fee) return NextResponse.json({ error: "Fee record not found" }, { status: 404 });

    const { paid } = summarizeFee(fee);
    if (parsed.data.totalAmount + 0.001 < paid) {
      return validationError(
        `Total fee cannot be less than the ${formatCurrency(paid)} already paid.`
      );
    }

    await prisma.studentFee.update({
      where: { id },
      data: {
        totalAmount: parsed.data.totalAmount,
        dueDate: startOfDay(new Date(parsed.data.dueDate)),
      },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError("PATCH /api/fees/[id]", err, "Failed to update fee");
  }
}
