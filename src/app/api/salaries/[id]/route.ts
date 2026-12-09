import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, serverError, validationError } from "@/lib/api-auth";
import { updateSalaryRecordSchema } from "@/lib/validations";
import { formatCurrency } from "@/lib/utils";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const { id } = await context.params;
    const parsed = updateSalaryRecordSchema.safeParse(await request.json());
    if (!parsed.success) return validationError(parsed.error.issues[0]?.message);

    const existing = await prisma.salaryRecord.findUnique({
      where: { id },
      select: { id: true, payments: { select: { amount: true } } },
    });
    if (!existing) return NextResponse.json({ error: "Salary record not found" }, { status: 404 });

    const paid = existing.payments.reduce((s, p) => s + Number(p.amount), 0);
    if (parsed.data.totalSalary + 0.001 < paid) {
      return validationError(`Salary cannot be less than the ${formatCurrency(paid)} already paid.`);
    }

    await prisma.salaryRecord.update({
      where: { id },
      data: {
        totalSalary: parsed.data.totalSalary,
        leavesTaken: parsed.data.leavesTaken,
        notes: parsed.data.notes || null,
      },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError("PATCH /api/salaries/[id]", err, "Failed to update salary record");
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const { id } = await context.params;
    const existing = await prisma.salaryRecord.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Salary record not found" }, { status: 404 });
    await prisma.salaryRecord.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError("DELETE /api/salaries/[id]", err, "Failed to remove salary record");
  }
}
