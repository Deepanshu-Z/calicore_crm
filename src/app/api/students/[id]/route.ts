import { NextResponse } from "next/server";
import { startOfDay } from "date-fns";
import { MembershipStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { getStudentProfile } from "@/lib/gym-queries";
import { updateStudentSchema } from "@/lib/validations";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const profile = await getStudentProfile(id);
  if (!profile) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }
  return NextResponse.json(profile);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateStudentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Validation failed" },
        { status: 400 }
      );
    }

    const existing = await prisma.student.findUnique({
      where: { id },
      include: {
        memberships: { orderBy: { createdAt: "desc" }, take: 1 },
        transactions: { orderBy: { transactionDate: "desc" }, take: 1 },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    if (parsed.data.email !== existing.email) {
      const conflict = await prisma.student.findUnique({
        where: { email: parsed.data.email },
      });
      if (conflict) {
        return NextResponse.json(
          { error: "Another student already uses this email." },
          { status: 409 }
        );
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.student.update({
        where: { id },
        data: {
          name: parsed.data.name,
          age: parsed.data.age,
          phone: parsed.data.phone,
          email: parsed.data.email,
          // undefined leaves a field unchanged; null clears it
          gender: parsed.data.gender,
          course: parsed.data.course,
          heightCm: parsed.data.heightCm,
          weightKg: parsed.data.weightKg,
        },
      });

      if (parsed.data.expiryDate && existing.memberships[0]) {
        const nextExpiry = startOfDay(new Date(parsed.data.expiryDate));
        const todayStart = startOfDay(new Date());
        await tx.membership.update({
          where: { id: existing.memberships[0].id },
          data: {
            expiryDate: nextExpiry,
            status:
              nextExpiry < todayStart
                ? MembershipStatus.expired
                : MembershipStatus.active,
          },
        });
      }

      if (typeof parsed.data.amount === "number" && existing.transactions[0]) {
        await tx.transaction.update({
          where: { id: existing.transactions[0].id },
          data: { amount: parsed.data.amount },
        });
      }
    });

    const updated = await getStudentProfile(id);
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/students/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update student" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json(
      { error: "Only admins can delete student records." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  await prisma.student.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
