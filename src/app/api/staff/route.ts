import { NextResponse } from "next/server";
import { startOfDay } from "date-fns";
import { prisma } from "@/lib/prisma";
import { requireAdmin, serverError, validationError } from "@/lib/api-auth";
import { employeeSchema } from "@/lib/validations";
import { buildSensitiveEmployeeData, currentMonthKey, ensurePayrollForMonth, getEmployees } from "@/lib/finance";
import { EncryptionKeyMissingError } from "@/lib/crypto";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;
  try {
    return NextResponse.json({ employees: await getEmployees() });
  } catch (err) {
    return serverError("GET /api/staff", err, "Failed to load staff");
  }
}

export async function POST(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const parsed = employeeSchema.safeParse(await request.json());
    if (!parsed.success) return validationError(parsed.error.issues[0]?.message);
    const d = parsed.data;

    const employee = await prisma.employee.create({
      data: {
        name: d.name,
        age: d.age,
        phone: d.phone || null,
        designation: d.designation || null,
        dateOfJoining: startOfDay(new Date(d.dateOfJoining)),
        monthlySalary: d.monthlySalary,
        isActive: d.isActive ?? true,
        ...buildSensitiveEmployeeData({ aadhaar: d.aadhaar, bankDetails: d.bankDetails }),
      },
    });

    // New hires appear on the current month's salary sheet straight away.
    await ensurePayrollForMonth(currentMonthKey());

    return NextResponse.json({ id: employee.id }, { status: 201 });
  } catch (err) {
    if (err instanceof EncryptionKeyMissingError) return validationError(err.message);
    return serverError("POST /api/staff", err, "Failed to add employee");
  }
}
