import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, serverError } from "@/lib/api-auth";

/** Deletes a mistaken student payment (admin only). The fee balance updates automatically. */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const { id } = await context.params;
    const tx = await prisma.transaction.findUnique({ where: { id }, select: { id: true } });
    if (!tx) return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    await prisma.transaction.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError("DELETE /api/payments/[id]", err, "Failed to delete payment");
  }
}
