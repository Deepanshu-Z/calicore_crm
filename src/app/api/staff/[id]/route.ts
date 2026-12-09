import { NextResponse } from "next/server";
import { startOfDay } from "date-fns";
import { prisma } from "@/lib/prisma";
import { requireAdmin, serverError, validationError } from "@/lib/api-auth";
import { employeeSchema } from "@/lib/validations";
import { buildSensitiveEmployeeData } from "@/lib/finance";
import { EncryptionKeyMissingError } from "@/lib/crypto";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const { id } = await context.params;
    const parsed = employeeSchema.safeParse(await request.json());
    if (!parsed.success) return validationError(parsed.error.issues[0]?.message);
    const d = parsed.data;

    const existing = await prisma.employee.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

    await prisma.employee.update({
      where: { id },
      data: {
        name: d.name,
        age: d.age,
        phone: d.phone || null,
        designation: d.designation || null,
        dateOfJoining: startOfDay(new Date(d.dateOfJoining)),
        monthlySalary: d.monthlySalary,
        ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
        ...buildSensitiveEmployeeData({ aadhaar: d.aadhaar, bankDetails: d.bankDetails }),
      },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof EncryptionKeyMissingError) return validationError(err.message);
    return serverError("PATCH /api/staff/[id]", err, "Failed to update employee");
  }
}

/** Permanently deletes an employee and their salary history (admin only). Prefer deactivating. */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const { id } = await context.params;
    const existing = await prisma.employee.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    await prisma.employee.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError("DELETE /api/staff/[id]", err, "Failed to delete employee");
  }
}
