import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, serverError } from "@/lib/api-auth";

/** Removes a mistaken salary payment; the month's remaining salary updates automatically. */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const { id } = await context.params;
    const existing = await prisma.salaryPayment.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    await prisma.salaryPayment.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError("DELETE /api/salary-payments/[id]", err, "Failed to delete salary payment");
  }
}
